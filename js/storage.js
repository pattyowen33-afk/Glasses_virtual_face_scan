// Small localStorage wrapper. Storage can be unavailable (private mode,
// blocked cookies), so every access is guarded and the app keeps working
// in memory.

const memory = {};

function read(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? (memory[key] ?? fallback) : JSON.parse(v);
  } catch {
    return memory[key] ?? fallback;
  }
}

function write(key, value) {
  memory[key] = value;
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* in-memory only */ }
}

const FAV = 'gfs.favorites';
const PREFS = 'gfs.prefs';
const PROFILE = 'gfs.profile';

export const loadFavorites = () => read(FAV, []);
export function toggleFavorite(id) {
  const favs = loadFavorites();
  const next = favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id];
  write(FAV, next);
  return next;
}

export const loadPrefs = () => read(PREFS, {});
export const savePrefs = (p) => write(PREFS, p);

export const loadProfile = () => read(PROFILE, null);
export const saveProfile = (p) => write(PROFILE, p);

const CUSTOM = 'gfs.customFrames';
export const loadCustomFrames = () => read(CUSTOM, []);
export const saveCustomFrames = (frames) => write(CUSTOM, frames);
