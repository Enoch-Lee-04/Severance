// ui.js: screens (login, welcome, terminal), overlays (menu, help, dialogs),
// toasts, and the typing effect. The in-theme dialog replaces confirm().

const $ = id => document.getElementById(id);

export class UI {
    constructor() {
        this.screens = {
            login: $('login-screen'),
            welcome: $('welcome-screen'),
            terminal: $('terminal'),
        };
        this.current = null;
        this.overlay = null;
        this.onOverlayChange = () => {};
        this.toastEl = $('toast');
        this.toastTimer = 0;
        this.zoomEl = $('zoom-indicator');
        this.zoomTimer = 0;

        // Esc closes the open overlay. preventDefault tells the game not to also
        // clear the selection for the same key press.
        document.addEventListener('keydown', e => {
            if (e.key !== 'Escape' || !this.overlay) return;
            if (this.overlay.dataset.dismissable === 'false') return;
            e.preventDefault();
            if (this.overlay.id === 'dialog-overlay') $('dialog-cancel').click();
            else this.closeOverlay();
        });
        // Clicking the dimmed backdrop closes an overlay (and cancels a dialog).
        for (const el of document.querySelectorAll('.overlay[data-dismissable="true"]')) {
            el.addEventListener('pointerdown', e => {
                if (e.target !== el) return;
                if (el.id === 'dialog-overlay') $('dialog-cancel').click();
                else this.closeOverlay();
            });
        }
    }

    show(name) {
        this.current = name;
        for (const [key, el] of Object.entries(this.screens)) el.hidden = key !== name;
    }

    openOverlay(id, focusSelector) {
        if (this.overlay && this.overlay.id !== id) this.overlay.hidden = true;
        const el = $(id);
        el.hidden = false;
        this.overlay = el;
        this.onOverlayChange(true);
        const focusEl = el.querySelector(focusSelector || '[data-autofocus]') || el.querySelector('button');
        if (focusEl) setTimeout(() => focusEl.focus({ preventScroll: true }), 30);
    }

    closeOverlay() {
        if (!this.overlay) return;
        this.overlay.hidden = true;
        this.overlay = null;
        this.onOverlayChange(false);
        // Hand focus back to the page so Space-to-pan and number keys keep working.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    }

    // Promise-based, in-theme replacement for confirm().
    confirm({ title, body, confirmText = 'OK', cancelText = 'Cancel', danger = false }) {
        $('dialog-title').textContent = title;
        $('dialog-body').textContent = body;
        const ok = $('dialog-confirm');
        const cancel = $('dialog-cancel');
        ok.textContent = confirmText;
        cancel.textContent = cancelText;
        ok.classList.toggle('btn-danger', danger);
        ok.classList.toggle('btn-primary', !danger);
        this.openOverlay('dialog-overlay', '#dialog-cancel');
        return new Promise(resolve => {
            const done = answer => {
                ok.onclick = null;
                cancel.onclick = null;
                this.closeOverlay();
                resolve(answer);
            };
            ok.onclick = () => done(true);
            cancel.onclick = () => done(false);
        });
    }

    toast(text, ms = 2600) {
        const el = this.toastEl;
        el.textContent = text;
        el.classList.add('show');
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => el.classList.remove('show'), ms);
    }

    hideToast() {
        clearTimeout(this.toastTimer);
        this.toastEl.classList.remove('show');
    }

    showZoom(zoom) {
        const el = this.zoomEl;
        el.textContent = `Zoom ${Math.round(zoom * 100)}%`;
        el.hidden = false;
        el.classList.add('show');
        clearTimeout(this.zoomTimer);
        this.zoomTimer = setTimeout(() => el.classList.remove('show'), 1100);
    }
}

// Types text into an element with small human pauses. Returns a controller
// whose `done` promise resolves when typing ends or skip() is called.
export function typeText(el, text, { speed = 38, onChar } = {}) {
    let i = 0;
    let timer = 0;
    let resolveDone;
    const done = new Promise(r => { resolveDone = r; });
    el.textContent = '';
    const step = () => {
        if (i >= text.length) {
            resolveDone();
            return;
        }
        el.textContent += text[i];
        if (onChar && text[i] !== ' ') onChar();
        i++;
        const ch = text[i - 1];
        const pause = ch === '.' || ch === '!' ? 280 : ch === ',' ? 140 : (Math.random() < 0.08 ? 120 : 0);
        timer = setTimeout(step, speed + pause + Math.random() * 18);
    };
    timer = setTimeout(step, 250);
    return {
        done,
        skip() {
            clearTimeout(timer);
            el.textContent = text;
            i = text.length;
            resolveDone();
        },
    };
}
