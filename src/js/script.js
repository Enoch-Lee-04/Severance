// script.js: entry point. Wires the pieces together and runs the flow:
// login -> welcome message -> terminal. Everything is set up exactly once;
// starting a new file only swaps the game state (see game.startFile).

import { GridView } from './grid.js';
import { BinsView } from './bins.js';
import { attachInput, isTyping } from './input.js';
import { Game } from './game.js';
import { UI, typeText } from './ui.js';
import { Ending } from './ending.js';
import { Sound } from './audio.js';
import { setFxLayer, wait } from './fx.js';
import * as store from './storage.js';
import { DIFFICULTIES, DEFAULT_DIFFICULTY, FINALE_FILE, PERKS, QUOTA } from './config.js';

const $ = id => document.getElementById(id);
const debug = new URLSearchParams(location.search).has('debug');
const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
let lastHex = '';

// ----- saved settings and profile -----

const settings = { muted: false, difficulty: DEFAULT_DIFFICULTY, ...store.load('settings', {}) };
if (!DIFFICULTIES[settings.difficulty]) settings.difficulty = DEFAULT_DIFFICULTY;
let profile = store.load('profile', null);
if (!profile || typeof profile.first !== 'string') profile = null;

// ----- build everything once -----

const ui = new UI();
const sound = new Sound();
sound.setMuted(settings.muted);
setFxLayer($('fx-layer'));

const css = getComputedStyle(document.documentElement);
const cssVar = name => css.getPropertyValue(name).trim();

let game = null;
const view = new GridView($('grid-canvas'), { onCameraChange: updateHex });
const bins = new BinsView($('bins'), { onBinClick: b => game.deposit(b) });
const ending = new Ending({
    ui,
    sound,
    colors: ['--fg', '--wo', '--fc', '--dr', '--ma', '--white'].map(cssVar),
});
game = new Game({
    view, bins, ui, sound, ending, settings, profile,
    header: { name: $('file-name'), percent: $('file-percent'), fill: $('header-fill') },
});
game.onFileChange = updateHex;
attachInput({ canvas: $('grid-canvas'), view, game, isActive: () => game.active });

ui.onOverlayChange = refreshActive;
game.startFile();
renderSoundButton();

if (debug) window.__mdr = { game, view, bins, ui, sound, store };
document.fonts?.load('800 18px Nunito').catch(() => {});

// ----- screen state -----

function refreshActive() {
    const onTerminal = ui.current === 'terminal';
    game.active = onTerminal && !ui.overlay;
    view.paused = !onTerminal || ui.overlay?.id === 'ending-overlay';
    if (!game.active) view.clearPointer();
    // An overlay covers the screens, so the keyboard must not reach them either.
    for (const el of Object.values(ui.screens)) el.inert = !!ui.overlay;
}

// The hex readout in the footer follows the camera as you pan.
function updateHex() {
    const s = game?.session;
    if (!s) return;
    const seed = s.file.seed;
    const x = ((seed & 0xffffff) + Math.floor(view.cx * 2459)) & 0xffffff;
    const y = (((seed >>> 8) & 0xffffff) + Math.floor(view.cy * 3571)) & 0xffffff;
    const hex = n => `0x${n.toString(16).toUpperCase().padStart(6, '0')}`;
    const text = hex(x) + hex(y);
    if (text === lastHex) return;
    lastHex = text;
    $('hex-x').textContent = hex(x);
    $('hex-y').textContent = hex(y);
}

// ----- login -----

const firstInput = $('first-name');
const lastInput = $('last-name');
const cleanName = v => v.replace(/\s+/g, ' ').trim().slice(0, 24);

function showLogin() {
    const returning = !!profile;
    $('login-fields').hidden = returning;
    $('switch-user').hidden = !returning;
    $('login-welcome').textContent = returning ? `Welcome back, ${endSentence(game.refinerName)}` : 'Welcome to Lumon Industries';
    $('login-button').textContent = returning ? 'Resume Work' : 'Begin Work';
    ui.show('login');
    refreshActive();
    if (!returning && !coarsePointer) setTimeout(() => firstInput.focus(), 60);
    else if (returning) setTimeout(() => $('login-button').focus(), 60);
}

for (const input of [firstInput, lastInput]) {
    input.addEventListener('input', () => input.classList.remove('invalid'));
}

$('login-form').addEventListener('submit', e => {
    e.preventDefault();
    sound.unlock();
    if (!profile) {
        const first = cleanName(firstInput.value);
        const last = cleanName(lastInput.value);
        firstInput.classList.toggle('invalid', !first);
        lastInput.classList.toggle('invalid', !last);
        if (!first || !last) {
            sound.reject();
            (first ? lastInput : firstInput).focus();
            return;
        }
        profile = { first, last };
        store.save('profile', profile);
        game.profile = profile;
        runWelcome(`Welcome to Lumon, ${endSentence(game.refinerName)} You will be working as part of Lumon's Macrodata Refinement department. The work you'll be doing is mysterious and important. Good luck and praise Kier!`);
        return;
    }
    const pct = Math.floor(game.percent() * 100);
    const where = pct > 0
        ? `${game.session.file.name} is ${pct}% refined.`
        : `Your next file is ${game.session.file.name}.`;
    runWelcome(`Welcome back, ${endSentence(game.refinerName)} ${where} Your work remains mysterious and important.`);
});

// "Mark S." already ends a sentence; "Refiner" needs a period.
function endSentence(text) {
    return /[.!?]$/.test(text) ? text : `${text}.`;
}

$('switch-user').addEventListener('click', async () => {
    const ok = await ui.confirm({
        title: 'Clock in as someone else?',
        body: 'This clears the saved refiner, progress and perks on this device.',
        confirmText: 'Clear and continue',
        danger: true,
    });
    if (ok) game.clockOut();
});

// ----- welcome message -----

async function runWelcome(message) {
    ui.show('welcome');
    refreshActive();
    const skipBtn = $('welcome-skip');
    const typer = typeText($('typing-text'), message, { speed: 34, onChar: () => sound.typeClick() });
    const skipped = new Promise(resolve => {
        skipBtn.onclick = () => {
            typer.skip();
            resolve();
        };
    });
    setTimeout(() => skipBtn.focus({ preventScroll: true }), 60);
    await Promise.race([typer.done.then(() => wait(2200)), skipped]);
    skipBtn.onclick = null;
    enterTerminal();
}

function enterTerminal() {
    ui.show('terminal');
    refreshActive();
    view.resize();
    game.onEnterTerminal();
    if (!settings.muted) sound.startHum();
    if (!store.load('seen-hint', false)) {
        store.save('seen-hint', true);
        ui.toast(coarsePointer
            ? 'Find the scary numbers. Press and hold, then drag to box them. Tap a bin to refine.'
            : 'Find the scary numbers. Drag a box around them, then click a bin. Press ? for guidance.', 8000);
    }
}

// ----- menu, help, sound -----

function openMenu() {
    renderMenu();
    ui.openOverlay('menu-overlay');
}

function renderMenu() {
    const p = game.progress;
    $('menu-refiner').textContent = `Refiner ${game.refinerName}`;
    $('menu-file').textContent = `${game.session.file.name} · ${Math.floor(game.percent() * 100)}%`;
    $('menu-quota').textContent = p.filesCompleted >= QUOTA
        ? `${p.filesCompleted} files · quota met`
        : `${p.filesCompleted} of ${QUOTA} files`;
    const earned = PERKS.filter(perk => p.perks.includes(perk.id)).map(perk => perk.name);
    $('menu-perks').textContent = earned.length ? earned.join(', ') : 'None yet';
    for (const btn of document.querySelectorAll('[data-difficulty]')) {
        const on = btn.dataset.difficulty === settings.difficulty;
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-checked', String(on));
    }
    $('difficulty-note').textContent = DIFFICULTIES[settings.difficulty].note;
    $('menu-sound').textContent = `Sound: ${settings.muted ? 'Off' : 'On'}`;
    $('menu-debug').hidden = !debug;
}

$('menu-overlay').addEventListener('click', async e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.difficulty) {
        game.setDifficulty(btn.dataset.difficulty);
        renderMenu();
        return;
    }
    switch (btn.dataset.action) {
        case 'resume':
            ui.closeOverlay();
            break;
        case 'help':
            ui.openOverlay('help-overlay');
            break;
        case 'new-file':
            await game.newFile();
            break;
        case 'sound':
            toggleSound();
            renderMenu();
            break;
        case 'clock-out': {
            const ok = await ui.confirm({
                title: 'Clock out?',
                body: 'This signs you out and clears your saved progress and perks on this device.',
                confirmText: 'Clock out',
                cancelText: 'Stay',
                danger: true,
            });
            if (ok) game.clockOut();
            break;
        }
        case 'debug-reveal':
            view.debugReveal = !view.debugReveal;
            break;
        case 'debug-finish':
            ui.closeOverlay();
            game.debugFinish();
            break;
        case 'debug-finale':
            ui.closeOverlay();
            game.debugJumpTo(FINALE_FILE);
            break;
        default:
    }
});

$('help-overlay').addEventListener('click', e => {
    if (e.target.closest('[data-action="close"]')) ui.closeOverlay();
});

$('menu-button').addEventListener('click', openMenu);
$('sound-button').addEventListener('click', toggleSound);

function toggleSound() {
    settings.muted = !settings.muted;
    sound.unlock();
    sound.setMuted(settings.muted);
    if (!settings.muted && ui.current === 'terminal') sound.startHum();
    store.save('settings', settings);
    renderSoundButton();
}

function renderSoundButton() {
    const btn = $('sound-button');
    btn.textContent = settings.muted ? 'Sound Off' : 'Sound On';
    btn.setAttribute('aria-pressed', String(!settings.muted));
}

// Global shortcuts: ? or H for help, M for the menu.
document.addEventListener('keydown', e => {
    if (ui.current !== 'terminal' || ui.overlay || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '?' || e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        ui.openOverlay('help-overlay');
    } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        openMenu();
    }
});

document.addEventListener('visibilitychange', () => {
    if (document.hidden) sound.suspend();
    else sound.resume();
});

showLogin();
