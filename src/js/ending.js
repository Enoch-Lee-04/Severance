// ending.js: the sequence that plays when a file reaches 100%.
// Logo, "100% Complete", a report in Lumon's voice, quota progress, perks,
// and, for Cold Harbor, a celebration from Choreography and Merriment.

import { TEMPERS } from './config.js';
import { Confetti, wait } from './fx.js';
import { typeText } from './ui.js';

const $ = id => document.getElementById(id);

const escapeHTML = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function formatDuration(ms) {
    const total = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = n => String(n).padStart(2, '0');
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export class Ending {
    constructor({ ui, sound, colors }) {
        this.ui = ui;
        this.sound = sound;
        this.el = $('ending-overlay');
        this.presents = $('ending-presents');
        this.title = $('ending-title');
        this.subtitle = $('ending-subtitle');
        this.report = $('ending-report');
        this.actions = $('ending-actions');
        this.nextBtn = $('ending-next');
        this.mdeBtn = $('ending-mde');
        this.mdeStage = $('mde-stage');
        this.mdeCount = $('mde-countdown');
        this.mdeEnd = $('mde-end');
        this.confetti = new Confetti($('confetti'), colors);
        this.mde = null;
        this.mdeBtn.addEventListener('click', () => this.startMDE());
        this.mdeEnd.addEventListener('click', () => this.stopMDE());
    }

    async play(info) {
        const { fileName, isFinale } = info;
        this.reset();
        this.el.classList.add('phase-logo');
        this.ui.openOverlay('ending-overlay', '#ending-next');
        this.sound.chime();
        await wait(1800);

        if (isFinale) await this.celebrate(info.refiner);

        this.el.classList.add('phase-title');
        this.title.textContent = fileName;
        await typeText(this.subtitle, '100% Complete', { speed: 55, onChar: () => this.sound.typeClick() }).done;
        await wait(400);

        this.report.innerHTML = this.reportHTML(info);
        this.report.hidden = false;
        this.el.classList.add('phase-report');
        if (info.newPerks.length) setTimeout(() => this.sound.perk(), 900);
        await wait(600);

        this.mdeBtn.hidden = !info.newPerks.some(p => p.id === 'mde');
        this.actions.hidden = false;
        this.nextBtn.focus({ preventScroll: true });
        await new Promise(resolve => { this.nextBtn.onclick = resolve; });
        this.nextBtn.onclick = null;
        this.stopMDE();
        this.confetti.stop();
        this.ui.closeOverlay();
    }

    reset() {
        this.el.className = 'overlay ending-overlay';
        this.presents.textContent = '';
        this.title.textContent = '';
        this.subtitle.textContent = '';
        this.report.hidden = true;
        this.report.innerHTML = '';
        this.actions.hidden = true;
        this.mdeStage.hidden = true;
        this.el.scrollTop = 0;
    }

    reportHTML({ fileName, refiner, stats, tempers, filesCompleted, quota, newPerks, nextPerk }) {
        const accuracy = stats.deposited ? Math.round((stats.depositedScary / stats.deposited) * 100) : 100;
        const maxTemper = Math.max(1, ...TEMPERS.map(t => tempers[t]));
        const quotaPct = Math.min(100, (filesCompleted / quota) * 100);
        const quotaLine = filesCompleted >= quota
            ? `${filesCompleted} files refined. Quarterly quota met.`
            : `${filesCompleted} of ${quota} files.`;
        const nextLine = nextPerk
            ? ` Next perk: ${escapeHTML(nextPerk.name)} at ${nextPerk.at} file${nextPerk.at === 1 ? '' : 's'}.`
            : ' Every perk has been earned. Praise Kier.';
        const rejected = stats.rejected ? ` · ${stats.rejected} rejected` : '';
        const name = /[.!?]$/.test(refiner) ? refiner : `${refiner}.`;

        return `
            <p class="report-line">Congratulations on the completion of <b>${escapeHTML(fileName)}</b>, ${escapeHTML(name)} Your diligence honors Kier.</p>
            <div class="report-grid">
                <div class="report-col">
                    <dl class="report-stats">
                        <div><dt>Time on file</dt><dd>${formatDuration(stats.elapsedMs)}</dd></div>
                        <div><dt>Numbers refined</dt><dd>${stats.refined}</dd></div>
                        <div><dt>Accuracy</dt><dd>${accuracy}%</dd></div>
                        <div><dt>Batches</dt><dd>${stats.batches}${rejected}</dd></div>
                    </dl>
                    <div class="report-block">
                        <h3>Quarterly quota</h3>
                        <div class="quota-bar"><div class="quota-fill" style="width: calc((100% - 6px) * ${quotaPct / 100})"></div></div>
                        <p class="report-note">${quotaLine}${nextLine}</p>
                    </div>
                </div>
                <div class="report-col report-block">
                    <h3>Temper profile</h3>
                    ${TEMPERS.map(t => `
                        <div class="report-temper temper-${t}">
                            <span class="temper-label">${t}</span>
                            <span class="temper-bar"><span class="temper-fill" style="width: calc((100% - 4px) * ${tempers[t] / maxTemper})"></span></span>
                            <span class="report-count">${tempers[t]}</span>
                        </div>`).join('')}
                </div>
            </div>
            ${newPerks.map(p => `
                <div class="report-perk">
                    <h3>Perk awarded</h3>
                    <p class="perk-name">${escapeHTML(p.name)}</p>
                    <p class="perk-blurb">${escapeHTML(p.blurb)}</p>
                </div>`).join('')}
        `;
    }

    // Cold Harbor only: a nod to the Season 2 finale.
    async celebrate(refiner) {
        this.el.classList.add('phase-celebrate');
        this.presents.textContent = 'The Choreography and Merriment department is pleased to present';
        await wait(1700);
        const text = `Congratulations, ${refiner}`;
        this.title.innerHTML = [...text]
            .map((ch, k) => `<span class="march" style="--i:${k}">${ch === ' ' ? '&nbsp;' : escapeHTML(ch)}</span>`)
            .join('');
        this.sound.marchingBand();
        this.confetti.burst(170);
        setTimeout(() => this.confetti.burst(120), 2100);
        setTimeout(() => this.confetti.burst(90), 4200);
        await wait(6400);
        this.presents.textContent = '';
        this.title.textContent = '';
        this.el.classList.remove('phase-celebrate');
    }

    startMDE(seconds = 15) {
        if (this.mde) return;
        this.mdeStage.hidden = false;
        this.el.classList.add('phase-mde');
        const music = this.sound.groove(seconds);
        let left = seconds;
        this.mdeCount.textContent = `0:${String(left).padStart(2, '0')}`;
        const timer = setInterval(() => {
            left--;
            this.mdeCount.textContent = `0:${String(Math.max(0, left)).padStart(2, '0')}`;
            if (left <= 0) this.stopMDE();
        }, 1000);
        this.mde = { timer, music };
        this.mdeEnd.focus({ preventScroll: true });
    }

    stopMDE() {
        if (!this.mde) return;
        clearInterval(this.mde.timer);
        this.mde.music?.stop();
        this.mde = null;
        this.mdeStage.hidden = true;
        this.el.classList.remove('phase-mde');
        if (!this.actions.hidden) this.nextBtn.focus({ preventScroll: true });
    }
}
