import { TYPES, BARKS } from './types.js';

// Live game settings. Defaults match the shipped game; the admin panel saves overrides to
// Supabase (game_settings.data) and every player picks them up the next time the game loads.
export const DEFAULTS = Object.freeze({
  respectWhiff: 8,
  respectEscape: 15,
  respectClear: 40,
  whiffPenalty: 250,
  maxMultiplier: 10,
  bossHitsPerPart: 4,
  bossTime: 30,
  gameSpeed: 100,
  paceRamp: 4,
  paceCap: 40,
  hecklerFromLevel: 11,
  duckLevel: 4,
  points: Object.freeze({ hustler: 500, speedster: 900, armored: 1200, enforcer: 1500, boss: 10000, bruiser: 3000, heckler: 5000 }),
  taunts: Object.freeze([...BARKS.taunt]),
  announcement: '',
});

// [key, label, min, max, step, help]
export const NUMBER_FIELDS = [
  ['respectWhiff', 'Respect lost per whiff (%)', 0, 50, 1, 'Higher = harder'],
  ['respectEscape', 'Respect lost per escaped goose (%)', 0, 50, 1, 'Higher = harder'],
  ['respectClear', 'Respect regained per cleared round (%)', 0, 100, 1, 'Higher = easier'],
  ['whiffPenalty', 'Points lost per whiff', 0, 5000, 50, ''],
  ['maxMultiplier', 'Max streak multiplier (x)', 2, 20, 1, ''],
  ['bossHitsPerPart', 'Boss hits per weak spot', 1, 15, 1, 'Each boss has 3 weak spots'],
  ['bossTime', 'Seconds before a boss escapes', 10, 90, 1, 'Lower = harder'],
  ['gameSpeed', 'Overall goose speed (%)', 50, 150, 5, '100 = normal. Lower = slower, calmer game'],
  ['paceRamp', 'Speed-up per level (%)', 0, 15, 1, 'How much faster geese get each level'],
  ['paceCap', 'Max level speed-up (%)', 0, 150, 5, 'Geese never get faster than this, however high the level'],
  ['hecklerFromLevel', 'Yo mama goose can be shot from level', 1, 50, 1, 'From this level on, hit the yo mama heckler for bonus points'],
  ['duckLevel', 'Duck Hunt level', 1, 50, 1, 'On this level the heckler keeps popping up: smaller target, shorter window, double points'],
];

export const POINT_FIELDS = [
  ['hustler', 'Sidewalk Hustler'], ['speedster', 'Tracksuit Speedster'], ['armored', 'Armored Mallard'],
  ['enforcer', 'Shades Enforcer'], ['bruiser', 'Bruiser bounty'], ['boss', 'Boss takedown'],
  ['heckler', 'Yo mama heckler (times your multiplier)'],
];

const clampNum = (v, min, max, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};

// Turn whatever is stored (possibly partial or hand-edited) into a complete, safe settings object.
export function sanitize(data) {
  const d = data && typeof data === 'object' ? data : {};
  const out = {};
  NUMBER_FIELDS.forEach(([k, , min, max]) => { out[k] = clampNum(d[k], min, max, DEFAULTS[k]); });
  const pts = d.points && typeof d.points === 'object' ? d.points : {};
  out.points = {};
  Object.keys(DEFAULTS.points).forEach(k => { out.points[k] = clampNum(pts[k], 0, 100000, DEFAULTS.points[k]); });
  const taunts = Array.isArray(d.taunts)
    ? d.taunts.map(t => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 30)
    : [];
  out.taunts = taunts.length ? taunts : [...DEFAULTS.taunts];
  out.announcement = typeof d.announcement === 'string' ? d.announcement.trim().slice(0, 140) : '';
  return out;
}

let current = sanitize({});
export const cfg = () => current;

export function applySettings(data) {
  current = sanitize(data);
  ['hustler', 'speedster', 'armored', 'enforcer', 'boss'].forEach(k => { TYPES[k].pts = current.points[k]; });
  BARKS.taunt.length = 0;
  BARKS.taunt.push(...current.taunts.map(t => t.toUpperCase()));
  return current;
}
