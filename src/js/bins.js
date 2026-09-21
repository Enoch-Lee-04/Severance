// bins.js: the five bins along the bottom. When numbers go in, the bin's flaps
// swing open and a panel rises showing its four temper bars (WO, FC, DR, MA).

import { TEMPERS, BIN_COUNT } from './config.js';

export function binPercent(values, quotas) {
    let sum = 0;
    for (const t of TEMPERS) sum += quotas[t] ? Math.min(1, values[t] / quotas[t]) : 1;
    return sum / TEMPERS.length;
}

export class BinsView {
    constructor(root, { onBinClick }) {
        this.root = root;
        this.bins = [];
        for (let b = 0; b < BIN_COUNT; b++) {
            const label = String(b + 1).padStart(2, '0');
            const el = document.createElement('div');
            el.className = 'bin';
            el.dataset.bin = String(b);
            el.innerHTML = `
                <div class="bin-lid" aria-hidden="true">
                    <div class="bin-panel-clip">
                        <div class="bin-panel">
                            <div class="bin-panel-title">${label}</div>
                            ${TEMPERS.map(t => `
                                <div class="temper-row temper-${t}" data-temper="${t}">
                                    <span class="temper-label">${t}</span>
                                    <span class="temper-bar"><span class="temper-fill"></span></span>
                                </div>`).join('')}
                            <div class="bin-stamp"></div>
                        </div>
                    </div>
                    <span class="bin-flap bin-flap-left"></span>
                    <span class="bin-flap bin-flap-right"></span>
                </div>
                <button class="bin-label" type="button" aria-label="Bin ${label}">${label}</button>
                <div class="bin-progress" aria-hidden="true">
                    <div class="bin-progress-fill"></div>
                    <span class="bin-percentage">0%</span>
                </div>`;
            el.addEventListener('click', () => onBinClick(b));
            root.appendChild(el);
            this.bins.push({
                el,
                holds: 0,
                closeTimer: 0,
                lid: el.querySelector('.bin-lid'),
                stamp: el.querySelector('.bin-stamp'),
                fill: el.querySelector('.bin-progress-fill'),
                pct: el.querySelector('.bin-percentage'),
                rows: Object.fromEntries(TEMPERS.map(t => [t, el.querySelector(`.temper-${t}`)])),
                fills: Object.fromEntries(TEMPERS.map(t => [t, el.querySelector(`.temper-${t} .temper-fill`)])),
            });
        }
    }

    update(b, values, quotas) {
        const bin = this.bins[b];
        const pct = binPercent(values, quotas);
        const shown = pct >= 1 ? 100 : Math.floor(pct * 100);
        bin.fill.style.width = `${pct * 100}%`;
        bin.pct.textContent = `${shown}%`;
        bin.el.classList.toggle('full', pct >= 1);
        for (const t of TEMPERS) {
            const f = quotas[t] ? Math.min(1, values[t] / quotas[t]) : 1;
            bin.fills[t].style.width = `calc((100% - 4px) * ${f})`;
            bin.rows[t].classList.toggle('full', f >= 1);
        }
    }

    updateAll(shown, quotas) {
        for (let b = 0; b < BIN_COUNT; b++) this.update(b, shown[b], quotas[b]);
    }

    setHasSelection(on) {
        this.root.classList.toggle('has-selection', on);
    }

    // Opening is reference-counted so overlapping deposits keep the bin open.
    hold(b) {
        const bin = this.bins[b];
        bin.holds++;
        clearTimeout(bin.closeTimer);
        bin.el.classList.add('open');
    }

    release(b, delay = 0) {
        const bin = this.bins[b];
        bin.holds = Math.max(0, bin.holds - 1);
        if (bin.holds) return;
        clearTimeout(bin.closeTimer);
        bin.closeTimer = setTimeout(() => bin.el.classList.remove('open'), delay);
    }

    peek(b, ms = 1500) {
        this.hold(b);
        setTimeout(() => this.release(b), ms);
    }

    closeAll() {
        for (const bin of this.bins) {
            bin.holds = 0;
            clearTimeout(bin.closeTimer);
            bin.el.classList.remove('open');
        }
    }

    pulse(b, temper) {
        const row = this.bins[b].rows[temper];
        row.classList.remove('pulse');
        void row.offsetWidth;
        row.classList.add('pulse');
    }

    showStamp(b, text) {
        const { stamp } = this.bins[b];
        stamp.textContent = text;
        stamp.classList.remove('show');
        void stamp.offsetWidth;
        stamp.classList.add('show');
    }

    // Where flying numbers enter: the middle of the (open) panel.
    mouth(b) {
        const r = this.bins[b].lid.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height * 0.62 };
    }
}
