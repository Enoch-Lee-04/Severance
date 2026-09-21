// fx.js: numbers flying into (and bouncing out of) the bins, and confetti.

let layer = null;

export function setFxLayer(el) {
    layer = el;
}

const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);

// Animates one digit along a curved path from `from` to `to` (client coords).
// Resolves when it lands. The path is sampled into keyframes so the arc stays smooth.
export function flyDigit({
    text, from, to, fontSize, color,
    delay = 0, duration = 620, lift = 50,
    startScale = 1, endScale = 0.35, startOpacity = 1, endOpacity = 0.2,
}) {
    if (!layer) return Promise.resolve();
    const el = document.createElement('span');
    el.className = 'flying-digit';
    el.textContent = text;
    el.style.left = `${from.x}px`;
    el.style.top = `${from.y}px`;
    el.style.fontSize = `${fontSize}px`;
    if (color) el.style.color = color;
    layer.appendChild(el);

    const cx = (from.x + to.x) / 2;
    const cy = Math.min(from.y, to.y) - lift;
    const frames = [];
    const steps = 14;
    for (let k = 0; k <= steps; k++) {
        const u = k / steps;
        const t = easeInOut(u);
        const x = (1 - t) * (1 - t) * from.x + 2 * (1 - t) * t * cx + t * t * to.x;
        const y = (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * cy + t * t * to.y;
        const scale = startScale + (endScale - startScale) * t;
        frames.push({
            transform: `translate(${x - from.x}px, ${y - from.y}px) translate(-50%, -50%) scale(${scale})`,
            opacity: startOpacity + (endOpacity - startOpacity) * t,
            offset: u,
        });
    }
    const anim = el.animate(frames, { duration, delay, fill: 'both' });
    return anim.finished.then(() => el.remove(), () => el.remove());
}

export function clearFx() {
    if (layer) layer.replaceChildren();
}

// Confetti on a full-screen canvas, used by the Cold Harbor celebration.
export class Confetti {
    constructor(canvas, colors) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.colors = colors;
        this.parts = [];
        this.running = false;
        this.frame = this.frame.bind(this);
    }

    burst(count = 160) {
        const { width, height } = this.resize();
        for (let i = 0; i < count; i++) {
            this.parts.push({
                x: width * (0.1 + Math.random() * 0.8),
                y: -20 - Math.random() * height * 0.5,
                vx: (Math.random() - 0.5) * 0.25,
                vy: 0.05 + Math.random() * 0.2,
                rot: Math.random() * Math.PI,
                vr: (Math.random() - 0.5) * 0.012,
                w: 5 + Math.random() * 7,
                h: 3 + Math.random() * 5,
                color: this.colors[i % this.colors.length],
                wobble: Math.random() * Math.PI * 2,
            });
        }
        if (!this.running) {
            this.running = true;
            this.last = performance.now();
            requestAnimationFrame(this.frame);
        }
    }

    resize() {
        const rect = this.canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.canvas.width = Math.round(rect.width * dpr);
        this.canvas.height = Math.round(rect.height * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return rect;
    }

    frame(now) {
        const dt = Math.min(40, now - this.last);
        this.last = now;
        const { ctx } = this;
        const rect = this.canvas.getBoundingClientRect();
        ctx.clearRect(0, 0, rect.width, rect.height);
        for (const p of this.parts) {
            p.vy += 0.00022 * dt;
            p.wobble += 0.004 * dt;
            p.x += (p.vx + Math.sin(p.wobble) * 0.05) * dt;
            p.y += p.vy * dt;
            p.rot += p.vr * dt;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.wobble)));
            ctx.restore();
        }
        this.parts = this.parts.filter(p => p.y < rect.height + 30);
        if (this.parts.length && this.running) requestAnimationFrame(this.frame);
        else this.stop();
    }

    stop() {
        this.running = false;
        this.parts = [];
        const rect = this.canvas.getBoundingClientRect();
        this.ctx.clearRect(0, 0, rect.width, rect.height);
    }
}

export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
