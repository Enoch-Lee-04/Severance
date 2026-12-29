// Run with: npm test
// Covers what a player can't recover from: a file that can't be finished, and
// lost progress.

import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { BIN_COUNT, FILES } from '../src/js/config.js';
import { Game } from '../src/js/game.js';
import * as store from '../src/js/storage.js';

// Just enough of a browser for Game to run. Every test starts with empty storage.
let reloads;
beforeEach(() => {
    reloads = 0;
    setGlobals({
        localStorage: emptyStorage(),
        document: Object.assign(new EventTarget(), { visibilityState: 'visible' }),
        window: new EventTarget(),
        location: { reload: () => { reloads++; } },
    });
});

function setGlobals(values) {
    for (const [name, value] of Object.entries(values)) {
        Object.defineProperty(globalThis, name, { value, configurable: true });
    }
}

function emptyStorage() {
    const items = new Map();
    return {
        getItem: key => items.get(key) ?? null,
        setItem: (key, value) => items.set(key, value),
        removeItem: key => items.delete(key),
    };
}

// One browser tab with the game on screen. Only drawing and sound are faked.
function openTab() {
    const skip = () => {};
    const game = new Game({
        view: { tickers: new Set(), cx: 10, cy: 10, zoom: 1, setSession: skip, clearPointer: skip },
        bins: { closeAll: skip, setHasSelection: skip, updateAll: skip },
        header: { name: {}, percent: {}, fill: { style: {} } },
        ui: { confirm: async () => true, toast: skip },
        sound: { binClose: skip },
        ending: { play: async () => {} },
        settings: {},
    });
    game.animateDeposit = async () => {};
    game.startFile();
    game.active = true;
    return game;
}

// Drops one cluster, or the given numbers, into a bin.
function refine(game, cells = game.session.file.clusters[0].cells, bin = 0) {
    for (const i of cells) if (!game.session.refined[i]) game.select(i);
    if (game.session.selection.size) game.deposit(bin);
}

const showTab = () => document.dispatchEvent(new Event('visibilitychange'));
const closeTab = () => window.dispatchEvent(new Event('pagehide'));
const saves = () => [store.load('file'), store.load('progress')];

// ----- scoring -----

test('every file can be finished', () => {
    const game = openTab();
    game.finishFile = () => {};
    for (const [index, name] of FILES.entries()) {
        for (let cycle = 0; cycle < 20; cycle++) {
            Object.assign(game.progress, { index, cycle });
            game.startFile();
            const { session } = game;
            const clusters = session.file.clusters.map(cl => cl.cells);
            for (const cells of clusters) {
                for (let bin = 0; bin < BIN_COUNT; bin++) refine(game, cells, bin);
            }
            assert.equal(session.complete, true, `${name}, cycle ${cycle}`);
            assert.equal(session.stats.refined, clusters.flat().length, `${name}, cycle ${cycle}`);
        }
    }
});

test('a batch needs enough scary numbers, and only those count', () => {
    const game = openTab();
    const { file, stats } = game.session;
    const scary = file.clusters[0].cells[0];
    const [a, b] = [...file.clusterOf.keys()].filter(i => file.clusterOf[i] < 0);

    refine(game, [scary, a, b]);    // 1 in 3 is under Standard's 40%
    assert.deepEqual([stats.refined, stats.rejected], [0, 1]);
    refine(game, [scary, a]);       // 1 in 2 is enough
    assert.deepEqual([stats.refined, stats.rejected], [1, 1]);
});

// ----- saving -----

test('a reload brings back the saved progress', () => {
    const before = openTab();
    refine(before);
    const { stats, refined, filled, shown } = openTab().session;
    assert.ok(stats.refined > 0);
    assert.deepEqual(stats, before.session.stats);
    assert.deepEqual(refined, before.session.refined);
    assert.deepEqual(filled, before.session.filled);
    assert.deepEqual(shown, before.session.filled);
});

test('a damaged save is refused', () => {
    const game = openTab();
    refine(game);
    const good = store.load('file');
    const ordinary = game.session.file.clusterOf.indexOf(-1);
    const damage = {
        'it belongs to another file': s => { s.name = FILES[1]; },
        'its bars and numbers disagree': s => { s.refined.pop(); },
        'it refined an ordinary number': s => { s.refined[0] = ordinary; },
        'a bin is missing': s => { s.filled.pop(); },
    };
    for (const [what, spoil] of Object.entries(damage)) {
        const saved = structuredClone(good);
        spoil(saved);
        store.save('file', saved);
        assert.equal(openTab().session.refined.includes(1), false, what);
    }
});

test('clocking out leaves nothing behind', async () => {
    const game = openTab();
    refine(game);
    game.tick(1000);
    game.clockOut();
    await game.finishFile();        // the last batch lands while the page still reloads
    closeTab();
    assert.deepEqual(saves(), [null, null]);
});

test('New file does nothing once the file is finished', async () => {
    const game = openTab();
    game.session.complete = true;
    await game.newFile();
    assert.equal(game.progress.index, 0);
});

test('the only open tab is never reloaded', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const game = openTab();
    showTab();                      // nothing saved yet
    refine(game);
    showTab();
    await game.newFile();
    showTab();
    refine(game);
    const finished = game.finishFile();
    showTab();                      // the ending is on screen
    t.mock.timers.tick(1500);
    await finished;
    showTab();
    assert.equal(reloads, 0);
    assert.deepEqual([game.progress.index, game.progress.filesCompleted], [2, 1]);
});

for (const [what, storage] of [['blocks', () => undefined], ['wipes', emptyStorage]]) {
    test(`an open tab keeps its progress if the browser ${what} storage`, () => {
        const game = openTab();
        refine(game);
        const { refined } = game.session.stats;
        setGlobals({ localStorage: storage() });
        showTab();
        refine(game, game.session.file.clusters[1].cells);
        assert.equal(reloads, 0);
        assert.ok(game.session.stats.refined > refined);
    });
}

// ----- more than one tab -----

test('an old tab does not autosave over newer progress', () => {
    const old = openTab();
    const current = openTab();
    refine(current);
    const newest = saves();
    old.tick(60_000);               // on screen long enough to autosave
    assert.deepEqual(saves(), newest);
    old.tick(1000);
    closeTab();
    assert.deepEqual(saves(), newest);

    current.tick(60_000);           // the tab in use still autosaves
    assert.equal(store.load('file').stats.elapsedMs, 60_000);
});

test('a second window that is only visible does not get in the way', () => {
    const idle = openTab();
    const used = openTab();
    idle.tick(60_000);              // autosaves its time
    showTab();
    refine(used);
    assert.equal(reloads, 0);
    assert.equal(store.load('file').refined.length, used.session.stats.refined);
});

const elsewhere = {
    'refined numbers': tab => refine(tab),
    'finished the file': tab => { tab.finishFile(); },
    'clocked out': tab => tab.clockOut(),
};
const attempts = {
    'is shown again': showTab,
    'deposits numbers': old => refine(old, old.session.file.clusters[1].cells),
    'asks for a new file': old => old.newFile(),
    'finishes its file': old => old.finishFile(),
};
for (const [change, make] of Object.entries(elsewhere)) {
    for (const [attempt, act] of Object.entries(attempts)) {
        test(`another tab ${change}, then an old tab ${attempt}: it reloads and saves nothing`, async t => {
            t.mock.timers.enable({ apis: ['setTimeout'] });
            const old = openTab();
            make(openTab());
            reloads = 0;            // clocking out reloads its own tab too
            const newest = saves();
            const done = act(old);
            t.mock.timers.tick(1500);
            await done;
            old.tick(1000);
            showTab();              // must not start the reload over
            closeTab();
            assert.equal(reloads, 1);
            assert.deepEqual(saves(), newest);
        });
    }
}

test('an old ending screen reloads instead of starting the next file', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const old = openTab();
    const finished = old.finishFile();
    refine(openTab());              // another tab is already on the next file
    const newest = saves();
    t.mock.timers.tick(1500);       // "Begin next file"
    await finished;
    old.tick(1000);
    closeTab();
    assert.equal(reloads, 1);
    assert.deepEqual(saves(), newest);
});
