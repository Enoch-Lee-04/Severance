// input.js: one set of Pointer Events handlers for mouse, touch and pen.
//
// Mouse:  hover = magnifier, drag = box select, click = toggle a number,
//         wheel = pan, Ctrl+wheel (or trackpad pinch) = zoom,
//         middle-drag or Space+drag = pan.
// Touch:  the magnifier follows your finger, drag = pan (with momentum),
//         press and hold then drag = box select, tap = toggle, pinch = zoom.
// Keys:   arrows/WASD pan, + - 0 zoom, 1-5 deposit, Esc clears the selection.

const LONG_PRESS_MS = 380;
const TOUCH_SLOP = 9;       // px a finger can wobble before a press becomes a pan
const MOUSE_SLOP = 4;
const TOUCH_LENS_OFFSET = -46;  // show the magnifier above the fingertip
const KEY_PAN_SPEED = 0.75;     // px per ms

const KEYMAP = {
    ArrowLeft: 'left', a: 'left', A: 'left',
    ArrowRight: 'right', d: 'right', D: 'right',
    ArrowUp: 'up', w: 'up', W: 'up',
    ArrowDown: 'down', s: 'down', S: 'down',
};

export function isTyping(e) {
    const el = e.target;
    return el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

export function attachInput({ canvas, view, game, isActive }) {
    const pointers = new Map();
    const keys = new Set();
    let mode = 'idle';
    let start = null;
    let longTimer = 0;
    let pinch = null;
    let inertia = null;
    let velocity = { x: 0, y: 0 };
    let lastMove = 0;
    let spaceHeld = false;

    const local = e => {
        const rect = canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const lensAt = (p, type) => view.setPointer(p.x, p.y + (type === 'mouse' ? 0 : TOUCH_LENS_OFFSET));

    function reset() {
        clearTimeout(longTimer);
        mode = 'idle';
        start = null;
        pinch = null;
        view.setBox(null);
        canvas.classList.remove('panning');
    }

    canvas.addEventListener('pointerdown', e => {
        if (!isActive()) return;
        game.sound.unlock();
        const p = local(e);
        pointers.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType });
        try { canvas.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
        inertia = null;

        if (pointers.size === 2) {
            beginPinch();
            return;
        }
        if (pointers.size > 2) return;

        start = { x: p.x, y: p.y, additive: e.shiftKey || e.ctrlKey || e.metaKey };
        if (e.pointerType === 'mouse') {
            if (e.button === 1 || (e.button === 0 && spaceHeld)) {
                mode = 'pan';
                canvas.classList.add('panning');
                e.preventDefault();
            } else if (e.button === 0) {
                mode = 'press-mouse';
            } else {
                mode = 'idle';
            }
            return;
        }
        // Touch or pen
        mode = 'press-touch';
        lensAt(p, e.pointerType);
        clearTimeout(longTimer);
        longTimer = setTimeout(() => {
            if (mode !== 'press-touch') return;
            mode = 'box';
            if (navigator.vibrate) navigator.vibrate(12);
            view.setBox(start.x, start.y, start.x, start.y);
            game.sound.tick();
        }, LONG_PRESS_MS);
    });

    canvas.addEventListener('pointermove', e => {
        const p = local(e);
        const rec = pointers.get(e.pointerId);
        if (!rec) {
            if (e.pointerType === 'mouse' && isActive()) view.setPointer(p.x, p.y);
            return;
        }
        const prev = { x: rec.x, y: rec.y };
        rec.x = p.x;
        rec.y = p.y;
        if (mode === 'pinch') {
            updatePinch();
            return;
        }
        if (!start) return;
        lensAt(p, e.pointerType);
        const dist = Math.hypot(p.x - start.x, p.y - start.y);

        if (mode === 'press-mouse' && dist > MOUSE_SLOP) mode = 'box';
        if (mode === 'press-touch' && dist > TOUCH_SLOP) {
            clearTimeout(longTimer);
            mode = 'pan';
            lastMove = 0;
        }
        if (mode === 'box') {
            view.setBox(start.x, start.y, p.x, p.y);
        } else if (mode === 'pan') {
            const dx = p.x - prev.x;
            const dy = p.y - prev.y;
            view.panBy(-dx, -dy);
            const now = performance.now();
            if (lastMove) {
                const dt = Math.max(1, now - lastMove);
                velocity = { x: 0.7 * (dx / dt) + 0.3 * velocity.x, y: 0.7 * (dy / dt) + 0.3 * velocity.y };
            } else {
                velocity = { x: 0, y: 0 };
            }
            lastMove = now;
        }
    });

    function finish(e) {
        if (!pointers.has(e.pointerId)) return;
        pointers.delete(e.pointerId);
        clearTimeout(longTimer);

        if (mode === 'pinch') {
            if (pointers.size === 1) {
                const [rest] = pointers.values();
                start = { x: rest.x, y: rest.y, additive: false };
                mode = 'pan';
                lastMove = 0;
                pinch = null;
            } else if (pointers.size === 0) {
                reset();
            }
            return;
        }

        const p = local(e);
        if (e.type !== 'pointercancel' && start && isActive()) {
            if (mode === 'press-mouse' || mode === 'press-touch') {
                const i = view.cellAt(start.x, start.y);
                if (i >= 0) game.tapCell(i);
            } else if (mode === 'box') {
                game.boxSelect(view.cellsInRect(start.x, start.y, p.x, p.y), start.additive);
            } else if (mode === 'pan' && e.pointerType !== 'mouse' && lastMove && performance.now() - lastMove < 90) {
                inertia = { ...velocity };
            }
        }
        if (e.pointerType !== 'mouse') view.clearPointer();
        reset();
    }

    canvas.addEventListener('pointerup', finish);
    canvas.addEventListener('pointercancel', finish);
    canvas.addEventListener('pointerleave', e => {
        if (e.pointerType === 'mouse' && !pointers.size) view.clearPointer();
    });
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    function beginPinch() {
        clearTimeout(longTimer);
        view.setBox(null);
        view.clearPointer();
        const [a, b] = pointers.values();
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        mode = 'pinch';
    }

    function updatePinch() {
        const [a, b] = pointers.values();
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        view.panBy(-(mx - pinch.mx), -(my - pinch.my));
        if (view.zoomAt(d / pinch.d, mx, my)) game.showZoom();
        pinch = { d, mx, my };
    }

    // Wheel: pan by default, zoom with Ctrl. Trackpad pinch arrives as Ctrl+wheel
    // in Chrome and Edge, so laptops get pinch-to-zoom for free.
    canvas.addEventListener('wheel', e => {
        if (!isActive()) return;
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? view.h : 1;
        const p = local(e);
        if (e.ctrlKey || e.metaKey) {
            if (view.zoomAt(Math.exp(-e.deltaY * unit * 0.0022), p.x, p.y)) game.showZoom();
            return;
        }
        let dx = e.deltaX * unit;
        let dy = e.deltaY * unit;
        if (e.shiftKey && !dx) {
            dx = dy;
            dy = 0;
        }
        view.panBy(dx, dy);
        view.setPointer(p.x, p.y);
    }, { passive: false });

    document.addEventListener('keydown', e => {
        if (e.defaultPrevented || !isActive() || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === ' ') {
            if (e.target instanceof HTMLElement && e.target.closest('button')) return;
            spaceHeld = true;
            canvas.classList.add('can-pan');
            e.preventDefault();
            return;
        }
        const dir = KEYMAP[e.key];
        if (dir) {
            keys.add(dir);
            e.preventDefault();
            return;
        }
        if (e.key === '+' || e.key === '=') {
            if (view.zoomAt(1.15)) game.showZoom();
        } else if (e.key === '-' || e.key === '_') {
            if (view.zoomAt(1 / 1.15)) game.showZoom();
        } else if (e.key === '0') {
            view.setZoom(1);
            game.showZoom();
        } else if (e.key >= '1' && e.key <= '5') {
            game.deposit(Number(e.key) - 1);
        } else if (e.key === 'Escape') {
            game.clearSelection();
        } else {
            return;
        }
        e.preventDefault();
    });

    document.addEventListener('keyup', e => {
        const dir = KEYMAP[e.key];
        if (dir) keys.delete(dir);
        if (e.key === ' ') {
            spaceHeld = false;
            canvas.classList.remove('can-pan');
        }
    });

    window.addEventListener('blur', () => {
        keys.clear();
        spaceHeld = false;
        canvas.classList.remove('can-pan');
    });

    // Momentum after a touch flick, and smooth keyboard panning.
    view.tickers.add(dt => {
        if (inertia) {
            view.panBy(-inertia.x * dt, -inertia.y * dt);
            const decay = Math.exp(-dt / 300);
            inertia.x *= decay;
            inertia.y *= decay;
            if (Math.hypot(inertia.x, inertia.y) < 0.02) inertia = null;
        }
        if (keys.size && isActive()) {
            const step = KEY_PAN_SPEED * dt;
            view.panBy(
                (keys.has('right') ? step : 0) - (keys.has('left') ? step : 0),
                (keys.has('down') ? step : 0) - (keys.has('up') ? step : 0),
            );
        }
    });

    return {
        cancel() {
            pointers.clear();
            keys.clear();
            inertia = null;
            view.clearPointer();
            reset();
        },
    };
}
