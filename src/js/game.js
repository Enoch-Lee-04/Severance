// game.js: the rules. Selection, depositing into bins, scoring, saving, and
// moving between files. Rendering lives in grid.js and bins.js.
//
// Scoring in one paragraph: only numbers in hidden clusters count. A batch whose
// share of scary numbers is below the difficulty's threshold is rejected whole.
// Otherwise each scary number fills its temper's bar in the chosen bin until that
// bar is full; ordinary numbers and overflow bounce back to the grid. A bin's %
// is the average of its four bars, and the file's % is the average of the bins.

import { TEMPERS, TEMPER_INFO, BIN_COUNT, FILES, FINALE_FILE, PERKS, QUOTA, DIFFICULTIES, DEFAULT_DIFFICULTY } from './config.js';
import { createFile, refillDigit, zeroTempers } from './file.js';
import { binPercent } from './bins.js';
import { flyDigit, clearFx, wait } from './fx.js';
import * as store from './storage.js';

const AUTOSAVE_MS = 8000;

export class Game {
    constructor({ view, bins, ui, sound, ending, header, settings, profile }) {
        Object.assign(this, { view, bins, ui, sound, ending, header, settings, profile });
        this.session = null;
        this.finishing = false;
        this.active = false;      // terminal on screen and no overlay open
        this.saveId = store.load('save-id');    // the last change to the saves this tab knows of
        this.sinceSave = 0;
        this.rejectHints = 0;
        this.pendingFinish = false;
        this.loadProgress();

        view.tickers.add(dt => this.tick(dt));
        const flush = () => this.autosave();
        window.addEventListener('pagehide', flush);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') flush();
            else this.catchUp();
        });
    }

    // ----- campaign -----

    loadProgress() {
        const saved = store.load('progress', null);
        const p = {
            index: 0, cycle: 0, filesCompleted: 0, perks: [], lifetimeRefined: 0,
            ...(saved && typeof saved === 'object' ? saved : {}),
        };
        if (!Number.isInteger(p.index) || p.index < 0 || p.index >= FILES.length) p.index = 0;
        if (!Array.isArray(p.perks)) p.perks = [];
        this.progress = p;
    }

    saveProgress() {
        if (store.save('progress', this.progress)) this.markChanged();
    }

    get fileName() {
        return FILES[this.progress.index];
    }

    advance() {
        const p = this.progress;
        p.index++;
        if (p.index >= FILES.length) {
            p.index = 0;
            p.cycle++;
        }
    }

    get difficulty() {
        return DIFFICULTIES[this.settings.difficulty] || DIFFICULTIES[DEFAULT_DIFFICULTY];
    }

    setDifficulty(key) {
        if (!DIFFICULTIES[key]) return;
        this.settings.difficulty = key;
        this.view.tell = this.difficulty.tell;
        store.save('settings', this.settings);
    }

    // ----- files -----

    startFile() {
        clearFx();
        const file = createFile(this.fileName, this.progress.cycle);
        const session = makeSession(file);
        const saved = store.load('file', null);
        if (saved) restoreSession(session, saved);
        this.session = session;
        this.view.tell = this.difficulty.tell;
        this.view.setSession(session);
        this.bins.closeAll();
        this.bins.setHasSelection(false);
        this.renderAll();
        this.onFileChange?.();
        // A file that was finished just before the page closed still gets its
        // ending, once the terminal is on screen.
        this.pendingFinish = this.isComplete();
        if (this.pendingFinish && this.active) this.onEnterTerminal();
    }

    onEnterTerminal() {
        if (!this.pendingFinish) return;
        this.pendingFinish = false;
        setTimeout(() => this.finishFile(), 600);
    }

    save() {
        const s = this.session;
        if (!s || s.complete) return;
        const refined = [];
        for (let i = 0; i < s.refined.length; i++) if (s.refined[i]) refined.push(i);
        return store.save('file', {
            name: s.file.name,
            cycle: s.file.cycle,
            seed: s.file.seed,
            refined,
            filled: s.filled,
            stats: s.stats,
            camera: { cx: this.view.cx, cy: this.view.cy, zoom: this.view.zoom },
        });
    }

    // Every change in progress gets a new id. That is how a tab can tell that
    // another one has moved on. Autosaves keep the id: they only add time.
    markChanged() {
        const id = Math.random();
        if (store.save('save-id', id)) this.saveId = id;
    }

    // With no id at all, storage is blocked or was wiped: just keep playing.
    get upToDate() {
        const id = store.load('save-id');
        return id === null || id === this.saveId;
    }

    // Saves the time and camera, unless that would undo another tab's progress.
    autosave() {
        if (this.sinceSave && this.upToDate) this.save();
        this.sinceSave = 0;
    }

    // Called when the tab is shown again and before anything that changes the
    // saves. If another tab has moved on, reloads to continue from there and
    // returns true. Without a session, nothing is saved while the page reloads.
    catchUp() {
        if (!this.session) return true;
        if (this.upToDate) return false;
        this.session = null;
        location.reload();
        return true;
    }

    clockOut() {
        this.session = null;
        store.clearAll();
        this.markChanged();
        location.reload();
    }

    tick(dt) {
        const s = this.session;
        if (!s || !this.canPlay() || document.visibilityState !== 'visible') return;
        s.stats.elapsedMs += dt;
        this.sinceSave += dt;
        if (this.sinceSave > AUTOSAVE_MS) this.autosave();
    }

    canPlay() {
        return this.active && !!this.session && !this.session.complete && !this.finishing;
    }

    // ----- rendering helpers -----

    percent() {
        const s = this.session;
        let total = 0;
        for (let b = 0; b < BIN_COUNT; b++) total += binPercent(s.shown[b], s.file.quotas[b]);
        return total / BIN_COUNT;
    }

    renderHeader() {
        const pct = this.percent();
        const shown = pct >= 1 ? 100 : Math.floor(pct * 100);
        this.header.name.textContent = this.session.file.name;
        this.header.percent.textContent = `${shown}%`;
        this.header.fill.style.width = `${pct * 100}%`;
    }

    renderAll() {
        this.bins.updateAll(this.session.shown, this.session.file.quotas);
        this.renderHeader();
    }

    showZoom() {
        this.ui.showZoom(this.view.zoom);
    }

    // ----- selection -----

    select(i) {
        const s = this.session;
        if (s.hidden[i] || s.selected[i]) return;
        s.selected[i] = 1;
        s.selection.add(i);
    }

    deselect(i) {
        const s = this.session;
        if (!s.selected[i]) return;
        s.selected[i] = 0;
        s.selection.delete(i);
    }

    clearSelection() {
        const s = this.session;
        if (!s) return;
        for (const i of s.selection) s.selected[i] = 0;
        s.selection.clear();
        this.bins.setHasSelection(false);
    }

    tapCell(i) {
        if (!this.canPlay() || this.session.hidden[i]) return;
        if (this.session.selected[i]) this.deselect(i);
        else this.select(i);
        this.sound.select();
        this.bins.setHasSelection(this.session.selection.size > 0);
    }

    boxSelect(cells, additive) {
        if (!this.canPlay()) return;
        if (!additive) this.clearSelection();
        for (const i of cells) this.select(i);
        if (cells.length) this.sound.tick();
        this.bins.setHasSelection(this.session.selection.size > 0);
    }

    // ----- depositing -----

    deposit(b) {
        if (!this.canPlay() || this.catchUp()) return;
        const s = this.session;
        const f = s.file;
        const batch = [...s.selection].filter(i => !s.hidden[i]);
        if (!batch.length) {
            // Nothing selected: just peek inside the bin.
            this.bins.peek(b);
            this.sound.binOpen();
            return;
        }
        this.clearSelection();

        const scary = [];
        const ordinary = [];
        for (const i of batch) (f.clusterOf[i] >= 0 && !s.refined[i] ? scary : ordinary).push(i);

        s.stats.batches++;
        s.stats.deposited += batch.length;
        s.stats.depositedScary += scary.length;

        const accepted = [];
        const bounced = [];
        const fullTempers = new Set();
        const rejected = scary.length / batch.length < this.difficulty.threshold;
        if (rejected) {
            s.stats.rejected++;
            bounced.push(...batch);
        } else {
            const room = {};
            for (const t of TEMPERS) room[t] = f.quotas[b][t] - s.filled[b][t];
            for (const i of scary) {
                const t = f.clusters[f.clusterOf[i]].temper;
                if (room[t] > 0) {
                    room[t]--;
                    accepted.push(i);
                } else {
                    bounced.push(i);
                    fullTempers.add(t);
                }
            }
            bounced.push(...ordinary);
        }

        // Commit the result now, so a reload mid-animation keeps it. The bars
        // catch up as each number lands.
        for (const i of accepted) {
            s.refined[i] = 1;
            s.filled[b][f.clusters[f.clusterOf[i]].temper]++;
            s.stats.refined++;
        }
        if (this.save()) this.markChanged();
        const completes = this.isComplete();
        if (completes) s.complete = true;

        this.animateDeposit(b, batch, new Set(accepted), { rejected, fullTempers, anyAccepted: accepted.length > 0 })
            .then(() => { if (completes) this.finishFile(); });
    }

    async animateDeposit(b, batch, accepted, info) {
        const s = this.session;
        const f = s.file;
        this.bins.hold(b);
        this.sound.binOpen();
        const mouth = this.bins.mouth(b);
        const size = this.view.fontPx * 1.4;
        const stagger = Math.min(34, 700 / batch.length);
        let feedbackShown = false;

        const flights = batch.map((i, k) => {
            const from = this.view.cellToClient(i);
            const text = String(s.digits[i]);
            s.hidden[i] = 1;
            return flyDigit({ text, from, to: mouth, fontSize: size, delay: 160 + k * stagger }).then(async () => {
                if (this.session !== s) return;
                if (accepted.has(i)) {
                    const t = f.clusters[f.clusterOf[i]].temper;
                    s.shown[b][t]++;
                    this.bins.update(b, s.shown[b], f.quotas[b]);
                    this.bins.pulse(b, t);
                    this.renderHeader();
                    this.sound.accept();
                    // The empty spot fills with an ordinary number a few seconds later.
                    setTimeout(() => {
                        if (this.session !== s) return;
                        s.digits[i] = refillDigit(f, i);
                        s.hidden[i] = 0;
                        s.fadeStart[i] = performance.now();
                    }, 3000 + Math.random() * 1800);
                    return;
                }
                if (!feedbackShown) {
                    feedbackShown = true;
                    this.feedback(b, info);
                }
                await wait(160);
                if (this.session !== s) return;
                await flyDigit({
                    text, from: mouth, to: this.view.cellToClient(i), fontSize: size,
                    duration: 560, lift: 70, startScale: 0.5, endScale: 1, startOpacity: 0.3, endOpacity: 1,
                });
                if (this.session === s) s.hidden[i] = 0;
            });
        });

        await Promise.all(flights);
        await wait(700);
        this.bins.release(b);
        this.sound.binClose();
    }

    feedback(b, { rejected, fullTempers, anyAccepted }) {
        const label = String(b + 1).padStart(2, '0');
        if (rejected) {
            this.bins.showStamp(b, 'Rejected');
            this.sound.reject();
            if (this.rejectHints++ < 3) this.ui.toast('Batch rejected: too many ordinary numbers');
        } else if (fullTempers.size) {
            this.bins.showStamp(b, 'Full');
            this.sound.reject();
            const names = [...fullTempers].map(t => TEMPER_INFO[t].name).join(' and ');
            this.ui.toast(`Bin ${label} cannot hold more ${names}`);
        } else if (!anyAccepted) {
            this.sound.reject();
        }
    }

    isComplete() {
        const s = this.session;
        for (let b = 0; b < BIN_COUNT; b++) {
            for (const t of TEMPERS) if (s.filled[b][t] < s.file.quotas[b][t]) return false;
        }
        return true;
    }

    // ----- completing and switching files -----

    async finishFile() {
        if (this.finishing || this.catchUp()) return;
        this.finishing = true;
        const s = this.session;
        s.complete = true;
        this.clearSelection();

        // Record credit before the ending plays, so a reload can't lose it.
        const p = this.progress;
        p.filesCompleted++;
        p.lifetimeRefined += s.stats.refined;
        const newPerks = PERKS.filter(perk => perk.at === p.filesCompleted && !p.perks.includes(perk.id));
        p.perks.push(...newPerks.map(perk => perk.id));
        const isFinale = s.file.name === FINALE_FILE;
        this.advance();
        this.saveProgress();
        store.remove('file');

        // The numbers drain away, then the ending takes over.
        this.bins.closeAll();
        this.view.clearPointer();
        this.view.drainStart = performance.now();
        this.sound.binClose();
        await wait(1500);

        await this.ending.play({
            fileName: s.file.name,
            refiner: this.refinerName,
            stats: { ...s.stats },
            tempers: { ...s.file.totals },
            filesCompleted: p.filesCompleted,
            quota: QUOTA,
            newPerks,
            nextPerk: PERKS.find(perk => perk.at > p.filesCompleted) || null,
            isFinale,
        });

        this.finishing = false;
        if (!this.catchUp()) this.startFile();
    }

    async newFile() {
        const ok = await this.ui.confirm({
            title: 'Start a new file?',
            body: `Your progress on ${this.session.file.name} will be lost, and it won't count toward your quota.`,
            confirmText: 'New file',
            cancelText: 'Keep working',
        });
        // A finished file is about to get its ending, so there is nothing to drop.
        if (!ok || this.catchUp() || this.session.complete) return;
        this.advance();
        this.saveProgress();
        store.remove('file');
        this.startFile();
        this.ui.toast(`Now refining ${this.session.file.name}`);
    }

    get refinerName() {
        const { first, last } = this.profile || {};
        return first ? `${first} ${last ? `${last[0].toUpperCase()}.` : ''}`.trim() : 'Refiner';
    }

    // ----- debug helpers (?debug in the URL) -----

    // Refines everything except one cluster, then points the camera at it.
    debugFinish() {
        const s = this.session;
        const f = s.file;
        const remaining = f.clusters.filter(cl => cl.cells.some(i => !s.refined[i]));
        if (!remaining.length) return;
        const keep = remaining[remaining.length - 1];
        let auto = 0;
        for (const cl of remaining) {
            if (cl === keep) continue;
            for (const i of cl.cells) {
                if (s.refined[i]) continue;
                const b = [...Array(BIN_COUNT).keys()].find(k => s.filled[k][cl.temper] < f.quotas[k][cl.temper]);
                if (b === undefined) continue;
                s.refined[i] = 1;
                s.filled[b][cl.temper]++;
                s.shown[b][cl.temper]++;
                s.digits[i] = refillDigit(f, i);
                auto++;
            }
        }
        s.stats.refined += auto;
        s.stats.batches += remaining.length - 1;
        s.stats.deposited += auto;
        s.stats.depositedScary += auto;
        this.renderAll();
        if (this.save()) this.markChanged();
        this.view.centerOnCells(keep.cells);
        return keep.cells.filter(i => !s.refined[i]);
    }

    debugJumpTo(name) {
        const index = FILES.indexOf(name);
        if (index < 0) return;
        this.progress.index = index;
        this.saveProgress();
        store.remove('file');
        this.startFile();
    }
}

function makeSession(file) {
    const n = file.cols * file.rows;
    return {
        file,
        digits: Uint8Array.from(file.digits),
        refined: new Uint8Array(n),
        hidden: new Uint8Array(n),
        fadeStart: new Float64Array(n),
        selected: new Uint8Array(n),
        selection: new Set(),
        filled: Array.from({ length: BIN_COUNT }, zeroTempers),
        shown: Array.from({ length: BIN_COUNT }, zeroTempers),
        stats: { elapsedMs: 0, deposited: 0, depositedScary: 0, refined: 0, batches: 0, rejected: 0 },
        complete: false,
        camera: null,
    };
}

// Applies a saved file state, but only if it belongs to this exact file and
// its numbers add up. Anything suspicious starts the file fresh instead.
function restoreSession(session, saved) {
    const f = session.file;
    if (!saved || saved.name !== f.name || saved.cycle !== f.cycle || saved.seed !== f.seed) return;
    if (!Array.isArray(saved.refined) || !Array.isArray(saved.filled) || saved.filled.length !== BIN_COUNT) return;

    const perTemper = zeroTempers();
    for (const i of saved.refined) {
        if (!Number.isInteger(i) || i < 0 || i >= f.clusterOf.length || f.clusterOf[i] < 0) return;
        perTemper[f.clusters[f.clusterOf[i]].temper]++;
    }
    for (const t of TEMPERS) {
        let sum = 0;
        for (let b = 0; b < BIN_COUNT; b++) {
            const v = saved.filled[b]?.[t];
            if (!Number.isInteger(v) || v < 0 || v > f.quotas[b][t]) return;
            sum += v;
        }
        if (sum !== perTemper[t]) return;
    }

    for (const i of saved.refined) {
        session.refined[i] = 1;
        session.digits[i] = refillDigit(f, i);
    }
    for (let b = 0; b < BIN_COUNT; b++) {
        for (const t of TEMPERS) {
            session.filled[b][t] = saved.filled[b][t];
            session.shown[b][t] = saved.filled[b][t];
        }
    }
    Object.assign(session.stats, saved.stats || {});
    if (saved.camera && Number.isFinite(saved.camera.cx) && Number.isFinite(saved.camera.cy)) session.camera = saved.camera;
}
