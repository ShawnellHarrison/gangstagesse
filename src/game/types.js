import { rand } from './save.js';

export const TYPES = {
  hustler:  { name: 'Sidewalk Hustler',    pts: 500,  hp: 1, spd: 1,    body: '#B3261E', wing: '#9A1F19', neck: '#1A1633', head: '#1A1633' },
  speedster:{ name: 'Tracksuit Speedster', pts: 900,  hp: 1, spd: 1.75, body: '#E0322D', wing: '#E0322D', neck: '#F4F1E8', head: '#F4F1E8' },
  armored:  { name: 'Armored Mallard',     pts: 1200, hp: 2, spd: 0.85, body: '#A08C74', wing: '#8A7660', neck: '#1E8A4A', head: '#1E8A4A' },
  enforcer: { name: 'Shades Enforcer',     pts: 1500, hp: 1, spd: 1.05, body: '#2B2B3A', wing: '#3D3D52', neck: '#F4F1E8', head: '#F4F1E8' },
  boss:     { name: 'Boss Swan',           pts: 10000, hp: 1, spd: 1, body: '#F4F1E8', wing: '#DCD6C6', neck: '#F4F1E8', head: '#F4F1E8' },
};

export const BOSSES = [
  { name: 'THE SWAN DON', short: 'SWAN DON', jacket: '#6B2FA0', trim: '#FFC83D', cop: false },
  { name: 'OFFICER GRAVY', short: 'GRAVY', jacket: '#1F3A8A', trim: '#E8B04A', cop: true },
  { name: 'MAMA CRUMBS', short: 'CRUMBS', jacket: '#C2477E', trim: '#FFC83D', cop: false },
];

// Themed stages: 5 rounds each, boss wave caps every stage.
export const STAGE_LIST = [
  { name: 'THE POND', short: 'THE POND', from: 1, to: 5, theme: 'dusk', tag: 'HOME BLOCK', spd: 1,
    mix: { hustler: 1, speedster: 0.35, armored: 0, enforcer: 0 } },
  { name: 'DOWNTOWN ROOFTOPS', short: 'ROOFTOPS', from: 6, to: 10, theme: 'night', tag: 'HIGH-RISE HEAT', spd: 1.08,
    mix: { hustler: 0.8, speedster: 0.7, armored: 0.5, enforcer: 0.4 } },
  { name: 'SUNSET YARD', short: 'SUNSET YARD', from: 11, to: 15, theme: 'sunset', tag: 'LOW-RIDER LOADING DOCKS', spd: 1.16,
    mix: { hustler: 0.7, speedster: 0.8, armored: 0.7, enforcer: 0.6 } },
  { name: 'GOLDEN DOCKS', short: 'GOLDEN DOCKS', from: 16, to: 20, theme: 'dawn', tag: 'DAWN RAID', spd: 1.24,
    mix: { hustler: 0.6, speedster: 0.9, armored: 0.8, enforcer: 0.8 } },
];

export function stageOf(round) {
  const r = Math.max(1, round || 1);
  for (const s of STAGE_LIST) if (r <= s.to) return s;
  return STAGE_LIST[STAGE_LIST.length - 1];
}

// [key, label, offsetX, offsetY, radius] — offsets in goose-local units
export const STAGES = [
  ['shades', 'SHADES', 42, -15, 15],
  ['chain', 'CHAIN', 24, 6, 14],
  ['jacket', 'JACKET', -12, 14, 24],
];

export const BARKS = {
  launch: ['MY BLOCK, MY POND!', 'MAKE WAY FOR THE FLOCK!', 'FRESH CRUMBS, FRESH FEATHERS!', 'YOU ARE BITCH MADE!'],
  juke: ['TOO SLOW, FOOL!', 'WHIFFED IT!', 'NICE TRY, PLAYA!', "CAN'T TOUCH THESE FEATHERS!"],
  taunt: ['YOU ARE BITCH MADE!', 'YOU ARE BITCH MADE!', 'YOU ARE BITCH MADE!', 'GO PRACTICE ON PIGEONS!', 'ALL CRUMBS, NO AIM!', 'GET OFF MY BLOCK!'],
  whiff: ['YOU ARE BITCH MADE!', 'YOU ARE BITCH MADE!', "CRUMBS AIN'T GONNA SAVE YOU!", 'MY GRANDMA AIMS BETTER!'],
};

export const POWERUPS = {
  scatter: { label: 'SCATTER BLAST', dur: 3 },
  slow: { label: 'SLOW-MO FREEZE', dur: 4 },
  fever: { label: 'GOLDEN SHELL FEVER', dur: 5 },
};

const UNLOCK = { hustler: 1, speedster: 2, armored: 4, enforcer: 6 };

export function pickType(round) {
  const entries = Object.entries(stageOf(round).mix).filter(([k]) => round >= UNLOCK[k]);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [k, w] of entries) { r -= w; if (r <= 0) return k; }
  return 'hustler';
}

export function makeGoose(type, W, H, L, round, opts = {}) {
  const sp = Math.min(W, H) * 0.3 * TYPES[type].spd * (opts.spdMult || 1);
  const g = {
    type, idx: opts.idx ?? -1, t: 0, ph: Math.random() * 6, hp: TYPES[type].hp,
    stun: 0, rot: 0, sp, k: 1, juke: 0, iframe: 0, roll: 0, brake: 0, boost: 0,
    dash: 0, cruise: rand(0.8, 1.6), stagger: 0, deflects: [], recover: 0,
    nextMove: rand(0.5, 1.1), ambient: !!opts.ambient, smoke: 0,
  };
  if (type === 'speedster') {
    const side = opts.side || (Math.random() < 0.5 ? 1 : -1);
    g.x = side > 0 ? -60 : W + 60;
    g.y = L.hudTop + 50 + Math.random() * (L.skyBot - L.hudTop - 130) * 0.7;
    g.vx = Math.cos(side > 0 ? rand(-0.25, 0.25) : Math.PI + rand(-0.25, 0.25));
    g.vy = Math.sin(side > 0 ? rand(-0.25, 0.25) : Math.PI + rand(-0.25, 0.25));
    g.state = 'fly'; g.base = g.y; g.life = 99;
  } else {
    g.x = opts.x != null ? opts.x : W * rand(0.15, 0.85);
    g.y = L.spawnY;
    const lean = opts.lean != null ? opts.lean : (Math.random() < 0.5 ? -1 : 1) * rand(0.35, 0.6);
    const ang = -Math.PI / 2 + lean;
    g.vx = Math.cos(ang); g.vy = Math.sin(ang); g.state = 'rise';
    g.life = opts.ambient ? 9 : Math.max(3.4, 6.8 - round * 0.3) + (type === 'armored' ? 1 : 0);
  }
  g.dir = g.vx >= 0 ? 1 : -1;
  return g;
}
