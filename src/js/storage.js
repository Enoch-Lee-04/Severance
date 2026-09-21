// storage.js: localStorage with a safety net. Private windows and blocked
// storage throw, so every call is wrapped and the game still runs without it.

const PREFIX = 'mdr:';
const KEYS = ['profile', 'settings', 'progress', 'file', 'seen-hint'];

export function load(key, fallback = null) {
    try {
        const raw = localStorage.getItem(PREFIX + key);
        return raw == null ? fallback : JSON.parse(raw);
    } catch {
        return fallback;
    }
}

export function save(key, value) {
    try {
        localStorage.setItem(PREFIX + key, JSON.stringify(value));
        return true;
    } catch {
        return false;
    }
}

export function remove(key) {
    try {
        localStorage.removeItem(PREFIX + key);
    } catch {
        /* storage unavailable */
    }
}

export function clearAll() {
    for (const key of KEYS) remove(key);
}
