// grid.js: draws the number grid on a <canvas> and owns the camera (pan + zoom).
// A canvas keeps thousands of moving numbers cheap on phones, and turns the
// magnifier, box selection and zoom into simple geometry.

import { hash2 } from './rng.js';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const LENS_RADIUS = 3.2;     // magnifier reach, in cells
const LENS_STRENGTH = 1.55;  // extra scale at the lens center (up to ~2.5x)
const EDGE_MARGIN = 0.35;    // how far past the grid edge the camera may go, in cells

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class GridView {
    constructor(canvas, { onCameraChange } = {}) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.onCameraChange = onCameraChange || (() => {});

        this.w = 0;
        this.h = 0;
        this.dpr = 1;
        this.pitch = 36;      // cell size at zoom 1, in CSS px
        this.baseFont = 18;
        this.zoom = 1;
        this.minZoom = 0.5;
        this.maxZoom = 2.6;
        this.cx = 0;          // camera center, in cells
        this.cy = 0;

        this.session = null;
        this.pointer = null;  // magnifier center, canvas px
        this.box = null;      // selection rectangle, canvas px
        this.tell = 1;        // difficulty: how strongly scary numbers move
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.debugReveal = false;
        this.paused = true;
        this.drainStart = 0;
        this.tickers = new Set();   // per-frame callbacks (inertia, key panning, timers)

        this._m = { dx: 0, dy: 0, alpha: 1, swell: 0 };
        this._fonts = new Map();
        this._special = [];
        this.readColors();

        this.last = performance.now();
        this.frame = this.frame.bind(this);
        requestAnimationFrame(this.frame);
        new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    }

    readColors() {
        const cs = getComputedStyle(document.documentElement);
        const v = (name, fallback) => cs.getPropertyValue(name).trim() || fallback;
        this.colors = {
            fg: v('--fg', '#9ff3ff'),
            white: v('--white', '#effdff'),
            WO: v('--wo', '#7dffbf'),
            FC: v('--fc', '#fff09a'),
            DR: v('--dr', '#ffc4f3'),
            MA: v('--ma', '#52c4ff'),
        };
    }

    font(px) {
        const size = Math.round(px * 2) / 2;
        let f = this._fonts.get(size);
        if (!f) {
            if (this._fonts.size > 300) this._fonts.clear();
            f = `800 ${size}px Nunito, "Arial Rounded MT Bold", system-ui, sans-serif`;
            this._fonts.set(size, f);
        }
        return f;
    }

    // ----- setup -----

    setSession(session) {
        this.session = session;
        this.pointer = null;
        this.box = null;
        this.drainStart = 0;
        this.updateZoomLimits();
        if (session.camera) {
            this.zoom = clamp(session.camera.zoom || 1, this.minZoom, this.maxZoom);
            this.cx = session.camera.cx;
            this.cy = session.camera.cy;
        } else {
            this.zoom = clamp(1, this.minZoom, this.maxZoom);
            this.cx = session.file.cols / 2;
            this.cy = session.file.rows / 2;
        }
        this.clampCamera();
        this.onCameraChange();
    }

    resize() {
        const parent = this.canvas.parentElement;
        const w = Math.max(1, Math.round(parent.clientWidth));
        const h = Math.max(1, Math.round(parent.clientHeight));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (w === this.w && h === this.h && dpr === this.dpr) return;
        this.w = w;
        this.h = h;
        this.dpr = dpr;
        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        const compact = w < 700 || h < 380;
        this.pitch = compact ? 32 : 36;
        this.baseFont = compact ? 16 : 18;
        this.updateZoomLimits();
        this.clampCamera();
        this.onCameraChange();
    }

    get cols() { return this.session ? this.session.file.cols : 1; }
    get rows() { return this.session ? this.session.file.rows : 1; }
    get cell() { return this.pitch * this.zoom; }        // on-screen cell size
    get fontPx() { return this.baseFont * this.zoom; }

    // The grid always covers the viewport, so you never see past its edge.
    updateZoomLimits() {
        if (!this.session || this.w < 2) return;
        const fit = Math.max(this.w / (this.cols * this.pitch), this.h / (this.rows * this.pitch));
        this.minZoom = Math.max(0.45, fit);
        this.maxZoom = Math.max(2.6, this.minZoom * 2);
        this.zoom = clamp(this.zoom, this.minZoom, this.maxZoom);
    }

    clampCamera() {
        if (!this.session) return;
        const S = this.cell;
        const hw = this.w / 2 / S;
        const hh = this.h / 2 / S;
        this.cx = this.cols < 2 * hw ? this.cols / 2 : clamp(this.cx, hw - EDGE_MARGIN, this.cols - hw + EDGE_MARGIN);
        this.cy = this.rows < 2 * hh ? this.rows / 2 : clamp(this.cy, hh - EDGE_MARGIN, this.rows - hh + EDGE_MARGIN);
    }

    // ----- camera -----

    panBy(dx, dy) {
        const S = this.cell;
        this.cx += dx / S;
        this.cy += dy / S;
        this.clampCamera();
        this.onCameraChange();
    }

    zoomAt(factor, px = this.w / 2, py = this.h / 2) {
        const S0 = this.cell;
        const wx = (px - this.w / 2) / S0 + this.cx;
        const wy = (py - this.h / 2) / S0 + this.cy;
        const next = clamp(this.zoom * factor, this.minZoom, this.maxZoom);
        if (Math.abs(next - this.zoom) < 1e-4) return false;
        this.zoom = next;
        const S1 = this.cell;
        this.cx = wx - (px - this.w / 2) / S1;
        this.cy = wy - (py - this.h / 2) / S1;
        this.clampCamera();
        this.onCameraChange({ zoomed: true });
        return true;
    }

    setZoom(z) {
        return this.zoomAt(z / this.zoom);
    }

    centerOnCells(cells) {
        let c0 = Infinity; let c1 = -Infinity; let r0 = Infinity; let r1 = -Infinity;
        for (const i of cells) {
            const c = i % this.cols;
            const r = (i / this.cols) | 0;
            c0 = Math.min(c0, c); c1 = Math.max(c1, c);
            r0 = Math.min(r0, r); r1 = Math.max(r1, r);
        }
        this.cx = (c0 + c1 + 1) / 2;
        this.cy = (r0 + r1 + 1) / 2;
        this.clampCamera();
        this.onCameraChange();
    }

    // ----- mapping between screen and cells -----

    cellAt(px, py) {
        if (!this.session) return -1;
        const S = this.cell;
        const c = Math.floor((px - this.w / 2) / S + this.cx);
        const r = Math.floor((py - this.h / 2) / S + this.cy);
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
        return r * this.cols + c;
    }

    // Cells whose centers fall inside a screen rectangle.
    cellsInRect(x0, y0, x1, y1) {
        const range = this.rectToCells(x0, y0, x1, y1);
        const out = [];
        if (!range) return out;
        for (let r = range.r0; r <= range.r1; r++) {
            for (let c = range.c0; c <= range.c1; c++) out.push(r * this.cols + c);
        }
        return out;
    }

    rectToCells(x0, y0, x1, y1) {
        if (!this.session) return null;
        const S = this.cell;
        const toCol = x => (x - this.w / 2) / S + this.cx;
        const toRow = y => (y - this.h / 2) / S + this.cy;
        const c0 = Math.max(0, Math.ceil(toCol(Math.min(x0, x1)) - 0.5));
        const c1 = Math.min(this.cols - 1, Math.floor(toCol(Math.max(x0, x1)) - 0.5));
        const r0 = Math.max(0, Math.ceil(toRow(Math.min(y0, y1)) - 0.5));
        const r1 = Math.min(this.rows - 1, Math.floor(toRow(Math.max(y0, y1)) - 0.5));
        return c1 < c0 || r1 < r0 ? null : { c0, c1, r0, r1 };
    }

    // Center of a cell in page (client) coordinates, for flying digits.
    cellToClient(i) {
        const rect = this.canvas.getBoundingClientRect();
        const S = this.cell;
        const c = i % this.cols;
        const r = (i / this.cols) | 0;
        return {
            x: rect.left + this.w / 2 + (c + 0.5 - this.cx) * S,
            y: rect.top + this.h / 2 + (r + 0.5 - this.cy) * S,
        };
    }

    setPointer(x, y) { this.pointer = { x, y }; }
    clearPointer() { this.pointer = null; }
    setBox(x0, y0, x1, y1) { this.box = x0 == null ? null : { x0, y0, x1, y1 }; }

    // ----- animation -----

    frame(now) {
        const raw = now - this.last;
        const dt = Math.min(50, raw);
        this.last = now;
        for (const fn of this.tickers) fn(dt, now);
        if (!this.paused && this.session && this.w > 1) {
            this.draw(now);
            this.watchFrameRate(raw);
        }
        requestAnimationFrame(this.frame);
    }

    // The CSS glow on the canvas is cheap with a GPU and expensive without one.
    // If frames run slow, switch to glowing only the magnified and selected numbers.
    watchFrameRate(raw) {
        if (this.lowFx || raw > 150 || document.visibilityState !== 'visible') return;
        this.frameAvg = this.frameAvg ? this.frameAvg * 0.93 + raw * 0.07 : raw;
        this.measuredMs = (this.measuredMs || 0) + raw;
        if (this.measuredMs > 2500 && this.frameAvg > 26) {
            this.lowFx = true;
            this.canvas.classList.add('low-fx');
        }
    }

    // How a number moves. Ordinary numbers float gently. Scary numbers get a tell
    // that depends on their temper, scaled by the difficulty.
    motion(i, t, tell) {
        const s = this.session;
        const f = s.file;
        const m = this._m;
        const ph = f.phase[i];
        m.alpha = 1;
        m.swell = 0;
        let dx = 0;
        let dy = 0;
        if (!this.reducedMotion) {
            const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * (t / f.period[i] + ph));
            dx = f.driftX[i] * u;
            dy = f.driftY[i] * u;
        }
        const id = s.refined[i] ? -1 : f.clusterOf[i];
        if (id >= 0 && tell > 0) {
            const cl = f.clusters[id];
            const cp = cl.phase;
            m.swell = 0.14 * tell;
            switch (cl.temper) {
                case 'WO': { // Woe: slow, heavy sag, dimming as it sinks
                    const sag = 0.5 + 0.5 * Math.sin(t * 0.9 + cp + ph * 1.3);
                    dy += tell * (1.2 + 3.4 * sag * sag);
                    dx *= 0.4;
                    m.alpha = Math.max(0.45, 1 - 0.3 * tell * sag);
                    break;
                }
                case 'FC': { // Frolic: quick, bouncy hops
                    const hop = Math.abs(Math.sin(t * 4.4 + cp + ph * 0.8));
                    dy -= tell * 4.4 * hop * hop;
                    dx += tell * 1.1 * Math.sin(t * 2.2 + ph * 6.28);
                    break;
                }
                case 'DR': { // Dread: fast trembling that comes and goes
                    const shiver = 0.55 + 0.45 * Math.sin(t * 1.3 + cp);
                    dx += tell * shiver * (1.1 * Math.sin(t * 38 + ph * 40) + 0.6 * Math.sin(t * 57 + ph * 17));
                    dy += tell * shiver * 0.9 * Math.sin(t * 43 + ph * 29);
                    break;
                }
                case 'MA': { // Malice: sudden sideways lunges, the whole group at once
                    const beat = t * 1.15 + cp / 6.28 + ph * 0.15;
                    const seg = Math.floor(beat);
                    const snap = Math.exp(-(beat - seg) * 7);
                    const dir = hash2(seg, id) < 0.5 ? -1 : 1;
                    dx += tell * 4.6 * dir * snap;
                    dy += tell * 1.2 * (hash2(seg + 99, id) - 0.5) * snap;
                    break;
                }
            }
        }
        m.dx = dx;
        m.dy = dy;
        return m;
    }

    draw(now) {
        const { ctx, w, h, dpr } = this;
        const s = this.session;
        const f = s.file;
        const cols = f.cols;
        const S = this.cell;
        const zoom = this.zoom;
        const t = now / 1000;
        const tell = this.tell;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const ox = w / 2 - this.cx * S;
        const oy = h / 2 - this.cy * S;
        const c0 = Math.max(0, Math.floor(-ox / S) - 1);
        const c1 = Math.min(cols - 1, Math.ceil((w - ox) / S));
        const r0 = Math.max(0, Math.floor(-oy / S) - 1);
        const r1 = Math.min(f.rows - 1, Math.ceil((h - oy) / S));

        if (this.debugReveal) this.drawReveal(ox, oy, S, c0, c1, r0, r1);

        const lens = this.pointer;
        const R2 = (LENS_RADIUS * S) ** 2;
        const base = this.baseFont * zoom;
        const draining = this.drainStart ? (now - this.drainStart) / 1000 : -1;
        const inBox = this.box ? this.rectToCells(this.box.x0, this.box.y0, this.box.x1, this.box.y1) : null;
        const special = this._special;
        special.length = 0;

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = 1;
        ctx.font = this.font(base);
        ctx.fillStyle = this.colors.fg;

        for (let r = r0; r <= r1; r++) {
            const rowY = oy + (r + 0.5) * S;
            for (let c = c0; c <= c1; c++) {
                const i = r * cols + c;
                if (s.hidden[i]) continue;
                const m = this.motion(i, t, tell);
                const x = ox + (c + 0.5) * S + m.dx * zoom;
                let y = rowY + m.dy * zoom;
                let alpha = m.alpha;
                let scale = 1;

                if (lens) {
                    const ddx = x - lens.x;
                    const ddy = y - lens.y;
                    const d2 = ddx * ddx + ddy * ddy;
                    if (d2 < R2) {
                        const u = 1 - d2 / R2;
                        scale = 1 + LENS_STRENGTH * u * u * (1 + m.swell);
                    }
                }
                const fade = s.fadeStart[i];
                if (fade) {
                    const a = (now - fade) / 700;
                    if (a >= 1) s.fadeStart[i] = 0;
                    else alpha *= Math.max(0, a);
                }
                if (draining >= 0) {
                    const d = Math.max(0, draining - hash2(i, 7) * 0.5);
                    y += 1100 * d * d * (0.6 + hash2(i, 3) * 0.8);
                    alpha *= Math.max(0, 1 - d * 1.2);
                    if (alpha <= 0.01) continue;
                }
                const sel = s.selected[i] === 1;
                const preview = inBox && c >= inBox.c0 && c <= inBox.c1 && r >= inBox.r0 && r <= inBox.r1;
                if (sel || preview || scale > 1.015 || alpha < 0.985) {
                    special.push({
                        i, x, y, alpha, bright: sel || preview,
                        scale: sel ? Math.max(scale, 1.4) : preview ? Math.max(scale, 1.2) : scale,
                    });
                } else {
                    ctx.fillText(DIGITS[s.digits[i]], x, y);
                }
            }
        }

        // Magnified, selected and fading numbers go last, smallest first, so the
        // biggest ones sit on top.
        if (special.length) {
            special.sort((a, b) => a.scale - b.scale);
            let lastFont = '';
            if (this.lowFx) {
                ctx.shadowColor = 'rgba(110, 215, 255, 0.75)';
                ctx.shadowBlur = 7 * zoom;
            }
            for (const p of special) {
                const font = this.font(base * p.scale);
                if (font !== lastFont) {
                    ctx.font = font;
                    lastFont = font;
                }
                ctx.globalAlpha = p.alpha;
                ctx.fillStyle = p.bright ? this.colors.white : this.colors.fg;
                ctx.fillText(DIGITS[s.digits[p.i]], p.x, p.y);
            }
            ctx.globalAlpha = 1;
            ctx.shadowBlur = 0;
        }

        if (this.box) this.drawBox();
    }

    drawBox() {
        const { ctx } = this;
        const { x0, y0, x1, y1 } = this.box;
        const x = Math.min(x0, x1);
        const y = Math.min(y0, y1);
        const bw = Math.abs(x1 - x0);
        const bh = Math.abs(y1 - y0);
        ctx.save();
        ctx.fillStyle = 'rgba(159, 243, 255, 0.07)';
        ctx.fillRect(x, y, bw, bh);
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = this.colors.fg;
        ctx.strokeRect(x + 0.5, y + 0.5, bw, bh);
        ctx.restore();
    }

    // Debug mode (?debug): shade every scary number with its temper color.
    drawReveal(ox, oy, S, c0, c1, r0, r1) {
        const { ctx } = this;
        const s = this.session;
        const f = s.file;
        ctx.save();
        ctx.globalAlpha = 0.28;
        for (let r = r0; r <= r1; r++) {
            for (let c = c0; c <= c1; c++) {
                const i = r * f.cols + c;
                const id = f.clusterOf[i];
                if (id < 0 || s.refined[i]) continue;
                ctx.fillStyle = this.colors[f.clusters[id].temper];
                ctx.fillRect(ox + c * S + 2, oy + r * S + 2, S - 4, S - 4);
            }
        }
        ctx.restore();
    }
}
