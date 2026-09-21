// audio.js: every sound is synthesized with the Web Audio API, so there are no
// audio files to load. Browsers only allow audio after a click or key press,
// so nothing plays until unlock() runs inside one.

const MASTER_VOLUME = 0.9;

export class Sound {
    constructor() {
        this.ctx = null;
        this.master = null;
        this.noiseBuffer = null;
        this.muted = false;
        this.hum = null;
        this.lastBlip = 0;
        this.music = [];
    }

    unlock() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            this.ctx = new AudioCtx();
            this.master = this.ctx.createGain();
            this.master.gain.value = this.muted ? 0 : MASTER_VOLUME;
            this.master.connect(this.ctx.destination);
            this.noiseBuffer = makeNoise(this.ctx);
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
    }

    get ready() {
        return !!this.ctx && this.ctx.state === 'running';
    }

    setMuted(muted) {
        this.muted = muted;
        if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, this.ctx.currentTime, 0.04);
    }

    // Low CRT/office hum. Laptop speakers can't play 55 Hz, so a few harmonics carry it.
    startHum() {
        if (!this.ctx || this.hum) return;
        const out = this.ctx.createGain();
        out.gain.value = 0;
        out.gain.setTargetAtTime(1, this.ctx.currentTime, 1.2);
        out.connect(this.master);
        const oscs = [[55, 0.018], [110, 0.01], [165, 0.004]].map(([freq, gain]) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.frequency.value = freq;
            g.gain.value = gain;
            osc.connect(g).connect(out);
            osc.start();
            return osc;
        });
        const air = this.ctx.createBufferSource();
        air.buffer = this.noiseBuffer;
        air.loop = true;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 500;
        const ag = this.ctx.createGain();
        ag.gain.value = 0.012;
        air.connect(lp).connect(ag).connect(out);
        air.start();
        this.hum = { out, nodes: [...oscs, air] };
    }

    stopHum() {
        if (!this.hum) return;
        const { out, nodes } = this.hum;
        out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
        setTimeout(() => nodes.forEach(n => n.stop()), 1500);
        this.hum = null;
    }

    tone({ freq, freqEnd, type = 'sine', dur = 0.15, gain = 0.08, attack = 0.005, when = 0, filter }) {
        if (!this.ready) return;
        const t0 = this.ctx.currentTime + when;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0);
        if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        let node = osc.connect(g);
        if (filter) {
            const f = this.ctx.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.value = filter;
            node = g.connect(f);
        }
        node.connect(this.master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
        return osc;
    }

    noise({ dur = 0.05, gain = 0.08, type = 'bandpass', freq = 2000, q = 1, when = 0 }) {
        if (!this.ready) return;
        const t0 = this.ctx.currentTime + when;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const f = this.ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(gain, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(f).connect(g).connect(this.master);
        src.start(t0, Math.random() * 1.5);
        src.stop(t0 + dur + 0.05);
        return src;
    }

    click() { this.noise({ dur: 0.03, gain: 0.05, freq: 2600, q: 3 }); }
    typeClick() { this.noise({ dur: 0.018, gain: 0.018, freq: 3200, q: 4 }); }

    // Keep the hum from playing in a background tab.
    suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
    tick() { this.tone({ freq: 1500, dur: 0.045, gain: 0.025, type: 'triangle' }); }
    select() { this.tone({ freq: 700, dur: 0.06, gain: 0.025, type: 'triangle' }); }

    binOpen() {
        this.tone({ freq: 120, freqEnd: 70, dur: 0.2, gain: 0.12 });
        this.noise({ dur: 0.25, gain: 0.025, type: 'lowpass', freq: 900 });
    }

    binClose() {
        this.tone({ freq: 90, freqEnd: 55, dur: 0.14, gain: 0.1 });
        this.noise({ dur: 0.05, gain: 0.035, freq: 1300 });
    }

    accept() {
        const now = performance.now();
        if (now - this.lastBlip < 45) return;
        this.lastBlip = now;
        this.tone({ freq: 860 + Math.random() * 260, dur: 0.08, gain: 0.022 });
    }

    reject() {
        this.tone({ freq: 150, dur: 0.1, gain: 0.05, type: 'square', filter: 900 });
        this.tone({ freq: 120, dur: 0.14, gain: 0.05, type: 'square', filter: 900, when: 0.13 });
    }

    chime() {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, k) => {
            this.tone({ freq, dur: 1.4, gain: 0.05, when: k * 0.16, attack: 0.012 });
            this.tone({ freq: freq * 2, dur: 0.9, gain: 0.012, when: k * 0.16, attack: 0.012 });
        });
    }

    perk() {
        [783.99, 987.77, 1174.66].forEach((freq, k) => this.tone({ freq, dur: 0.5, gain: 0.04, when: k * 0.09, type: 'triangle' }));
    }

    // Drum cadence plus a brass-ish fanfare for the Cold Harbor celebration.
    marchingBand() {
        if (!this.ready) return;
        const beat = 60 / 116;
        const sixteenth = beat / 4;
        const snare = [1, 0, 0.6, 0.8, 1, 0, 0.6, 0, 1, 0.5, 0.7, 0.8, 1, 0.6, 0.8, 1];
        for (let bar = 0; bar < 3; bar++) {
            for (let s = 0; s < 16; s++) {
                const when = (bar * 16 + s) * sixteenth;
                if (s % 4 === 0) this.tone({ freq: 70, freqEnd: 42, dur: 0.28, gain: 0.3, when });
                const hit = bar === 2 && s >= 12 ? 0.9 : snare[s];
                if (hit) this.noise({ dur: 0.09, gain: 0.07 + 0.09 * hit, type: 'highpass', freq: 1400, when });
                if (s === 0) this.noise({ dur: 0.7, gain: 0.035, type: 'highpass', freq: 6500, when });
            }
        }
        const notes = [
            [392, 0, 1], [523.25, 1, 1], [659.25, 2, 1], [783.99, 3, 2], [659.25, 5, 1], [783.99, 6, 2],
            [523.25, 8, 0.5], [587.33, 8.5, 0.5], [659.25, 9, 0.5], [698.46, 9.5, 0.5], [783.99, 10, 2],
        ];
        for (const [freq, at, len] of notes) {
            const opts = { freq, type: 'sawtooth', dur: len * beat * 0.95, gain: 0.03, attack: 0.03, when: at * beat, filter: 1900 };
            this.tone(opts);
            this.tone({ ...opts, freq: freq * 1.004, gain: 0.02 });
        }
        for (const freq of [523.25, 659.25, 783.99, 1046.5]) {
            this.tone({ freq, type: 'sawtooth', dur: beat * 2.2, gain: 0.018, attack: 0.04, when: 10 * beat, filter: 2200 });
        }
    }

    // A short upbeat loop for the Music Dance Experience perk. Returns a handle
    // so the experience can be ended early.
    groove(seconds = 15) {
        if (!this.ready) return { stop() {} };
        const nodes = [];
        const add = node => { if (node) nodes.push(node); };
        const beat = 60 / 118;
        const bass = [65.41, 65.41, 98, 110, 87.31, 87.31, 98, 73.42];
        const beats = Math.floor(seconds / beat);
        for (let b = 0; b < beats; b++) {
            const when = b * beat;
            add(this.tone({ freq: 60, freqEnd: 40, dur: 0.22, gain: 0.26, when }));
            add(this.noise({ dur: 0.04, gain: 0.05, type: 'highpass', freq: 7000, when: when + beat / 2 }));
            if (b % 2 === 1) add(this.noise({ dur: 0.12, gain: 0.08, type: 'bandpass', freq: 1800, q: 0.8, when }));
            add(this.tone({ freq: bass[b % bass.length], type: 'sawtooth', dur: beat * 0.45, gain: 0.05, filter: 600, when }));
            add(this.tone({ freq: bass[b % bass.length], type: 'sawtooth', dur: beat * 0.3, gain: 0.04, filter: 600, when: when + beat * 0.66 }));
            if (b % 4 === 2) {
                for (const f of [261.63, 329.63, 392]) {
                    add(this.tone({ freq: f * 2, type: 'square', dur: 0.12, gain: 0.012, filter: 1600, when: when + beat / 2 }));
                }
            }
        }
        return {
            stop() {
                for (const node of nodes) {
                    try { node.stop(); } catch { /* already stopped */ }
                }
            },
        };
    }
}

function makeNoise(ctx) {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
}
