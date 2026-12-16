export const RANKS = [
  { min: 0, name: 'Porch Duckling', perk: 'Default reticle' },
  { min: 2500, name: 'Alley Runner', perk: 'Neon crosshair + snapback reticle' },
  { min: 10000, name: 'Park Enforcer', perk: 'Chunky gold chain reticle + 808 bass boom' },
  { min: 25000, name: 'Pond Kingpin', perk: 'Golden shell reticle + bigger kill rings' },
  { min: 50000, name: 'Certified Gangta Goose', perk: 'Diamond grillz emblem + boombox blast' },
];

export const SAVE_KEY = 'gangtaGeese.v2';

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return { high: 0, life: 0, music: true, ...JSON.parse(raw) };
  } catch { /* corrupted or blocked storage */ }
  return { high: 0, life: 0, music: true };
}

const listeners = new Set();
// Called after every local save (used to sync progress to the player's account).
export function onSaveStored(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function storeSave(save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* storage unavailable */ }
  listeners.forEach(fn => { try { fn(save); } catch { /* listener failed */ } });
}

export function rankIdx(life) {
  let i = 0;
  RANKS.forEach((r, k) => { if (life >= r.min) i = k; });
  return i;
}

export const fmt = n => Math.round(n).toLocaleString('en-US');
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
