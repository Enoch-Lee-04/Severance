// file.js: builds a file from its name. The layout, the hidden clusters and each
// bin's hidden temper mix all come from one seed, so nothing is stored in the DOM.

import {
    GRID_COLS, GRID_ROWS, TEMPERS, BIN_COUNT,
    CLUSTERS_MIN, CLUSTERS_MAX, CLUSTER_SIZE_MIN, CLUSTER_SIZE_MAX,
} from './config.js';
import { hashString, mulberry32, randInt, shuffle, hash2 } from './rng.js';

const NEIGHBORS = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

export function seedFor(name, cycle = 0) {
    // The first time through, the seed is the name alone ("Cold Harbor" is always
    // the same file). Later cycles get fresh layouts.
    return hashString(cycle ? `${name}#${cycle}` : name);
}

export function createFile(name, cycle = 0) {
    const seed = seedFor(name, cycle);
    const rng = mulberry32(seed);
    const cols = GRID_COLS;
    const rows = GRID_ROWS;
    const n = cols * rows;

    // Every number gets a digit plus its own gentle float (like the old CSS animation).
    const digits = new Uint8Array(n);
    const phase = new Float32Array(n);
    const driftX = new Float32Array(n);
    const driftY = new Float32Array(n);
    const period = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        digits[i] = Math.floor(rng() * 10);
        phase[i] = rng();
        driftX[i] = rng() * 6 - 3;
        driftY[i] = rng() * 6 - 3;
        period[i] = 2.6 + rng() * 1.0;
    }

    // Plant the scary clusters.
    const clusterOf = new Int16Array(n).fill(-1);
    const blocked = new Uint8Array(n);
    const clusters = [];
    const count = randInt(rng, CLUSTERS_MIN, CLUSTERS_MAX);
    const tempers = shuffle(rng, Array.from({ length: count }, (_, k) => TEMPERS[k % TEMPERS.length]));
    const centers = [];

    for (let k = 0; k < count; k++) {
        // Best-candidate sampling: try a few spots, keep the one farthest from
        // existing clusters, so clusters spread across the whole file.
        let best = -1;
        let bestDist = -1;
        for (let attempt = 0; attempt < 14; attempt++) {
            const c = randInt(rng, 2, cols - 3);
            const r = randInt(rng, 2, rows - 3);
            const i = r * cols + c;
            if (blocked[i]) continue;
            let d = Infinity;
            for (const [cc, rr] of centers) d = Math.min(d, (cc - c) ** 2 + (rr - r) ** 2);
            if (d > bestDist) {
                bestDist = d;
                best = i;
            }
        }
        if (best < 0) continue;

        const size = randInt(rng, CLUSTER_SIZE_MIN, CLUSTER_SIZE_MAX);
        const cells = growCluster(best, size, cols, rows, blocked, rng);
        if (cells.length < CLUSTER_SIZE_MIN) continue;

        const id = clusters.length;
        for (const i of cells) clusterOf[i] = id;
        blockAround(cells, cols, rows, blocked, 2);
        centers.push([best % cols, Math.floor(best / cols)]);
        clusters.push({ id, temper: tempers[k], cells, phase: rng() * Math.PI * 2 });
    }

    const totals = zeroTempers();
    for (const cl of clusters) totals[cl.temper] += cl.cells.length;
    const totalScary = TEMPERS.reduce((sum, t) => sum + totals[t], 0);

    return {
        name, cycle, seed, cols, rows,
        digits, phase, driftX, driftY, period,
        clusterOf, clusters, totals, totalScary,
        quotas: makeQuotas(totals, rng),
    };
}

// Grows a compact blob by repeatedly adding the neighbor that touches the most
// cells already in the cluster (with some randomness).
function growCluster(start, size, cols, rows, blocked, rng) {
    const inCluster = new Set([start]);
    const cells = [start];
    while (cells.length < size) {
        const candidates = [];
        const weights = [];
        for (const i of cells) {
            const c = i % cols;
            const r = (i / cols) | 0;
            for (const [dc, dr] of NEIGHBORS) {
                const nc = c + dc;
                const nr = r + dr;
                if (nc < 1 || nr < 1 || nc > cols - 2 || nr > rows - 2) continue;
                const j = nr * cols + nc;
                if (blocked[j] || inCluster.has(j)) continue;
                let touching = 0;
                for (const [ec, er] of NEIGHBORS) {
                    if (inCluster.has((nr + er) * cols + (nc + ec))) touching += (ec === 0 || er === 0) ? 2 : 1;
                }
                candidates.push(j);
                weights.push(touching * touching);
            }
        }
        if (!candidates.length) break;
        let total = 0;
        for (const w of weights) total += w;
        let x = rng() * total;
        let pick = candidates[candidates.length - 1];
        for (let k = 0; k < candidates.length; k++) {
            x -= weights[k];
            if (x <= 0) {
                pick = candidates[k];
                break;
            }
        }
        inCluster.add(pick);
        cells.push(pick);
    }
    return cells;
}

// Keeps clusters from touching so each one reads as its own group.
function blockAround(cells, cols, rows, blocked, margin) {
    for (const i of cells) {
        const c = i % cols;
        const r = (i / cols) | 0;
        for (let dr = -margin; dr <= margin; dr++) {
            for (let dc = -margin; dc <= margin; dc++) {
                const nc = c + dc;
                const nr = r + dr;
                if (nc >= 0 && nr >= 0 && nc < cols && nr < rows) blocked[nr * cols + nc] = 1;
            }
        }
    }
}

// Splits each temper's total across the five bins with a random, hidden mix.
// The quotas add up exactly to what's in the file, so a perfect run fills every bar.
function makeQuotas(totals, rng) {
    const quotas = Array.from({ length: BIN_COUNT }, zeroTempers);
    for (const t of TEMPERS) {
        const weights = Array.from({ length: BIN_COUNT }, () => 0.35 + rng() * 1.3);
        const sum = weights.reduce((a, b) => a + b, 0);
        const raw = weights.map(w => (totals[t] * w) / sum);
        const counts = raw.map(Math.floor);
        let remainder = totals[t] - counts.reduce((a, b) => a + b, 0);
        const order = raw
            .map((v, b) => [v - Math.floor(v), b])
            .sort((a, b) => b[0] - a[0]);
        for (let k = 0; remainder > 0; k++, remainder--) counts[order[k % BIN_COUNT][1]]++;

        // Every bin wants at least one of every temper, so all four bars matter.
        for (let b = 0; b < BIN_COUNT; b++) {
            while (counts[b] < 1) {
                const donor = counts.indexOf(Math.max(...counts));
                if (counts[donor] <= 1) break;
                counts[donor]--;
                counts[b]++;
            }
        }
        counts.forEach((q, b) => { quotas[b][t] = q; });
    }
    return quotas;
}

export function zeroTempers() {
    return Object.fromEntries(TEMPERS.map(t => [t, 0]));
}

// The ordinary number that fills a cell after its scary number is refined.
export function refillDigit(file, index) {
    return Math.floor(hash2(file.seed, index) * 10);
}

export function temperOf(file, index) {
    const id = file.clusterOf[index];
    return id >= 0 ? file.clusters[id].temper : null;
}
