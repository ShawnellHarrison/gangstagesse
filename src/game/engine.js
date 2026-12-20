import { rankIdx, fmt, rand, pick, storeSave } from './save.js';
import { sfx, startMusic, stopMusic, audioOn } from './audio.js';
import { buildLayers } from './scene.js';
import { drawBird, drawFlip, drawTauntGoose, drawLoaf, drawDrone, drawReticle } from './sprites.js';
import { TYPES, BOSSES, STAGES, BARKS, POWERUPS, STAGE_LIST, stageOf, pickType, makeGoose } from './types.js';
import { XH_STYLES, createCrosshair, triggerCrosshairShot, updateCrosshair, drawCrosshair } from './crosshair.js';
import { cfg } from './settings.js';
import { crewOf } from './crews.js';
import { WEAPONS, WEAPON_ORDER, levelKind, BEST_FOR, unlockedWeapons, drawKnife } from './weapons.js';

const TAUNT_SIDES = ['bottomRight', 'bottomLeft', 'left', 'right', 'top'];
// Yo mama jokes from the heckler goose (PG, all about geese, bread and bad aim)
const YO_MAMA = [
  'YO MAMA SO SLOW, A PIGEON LAPPED HER!',
  'YO MAMA SO BROKE, SHE PAYS IN CRUMBS!',
  'YO MAMA AIM SO BAD, SHE MISSED THE WHOLE POND!',
  'YO MAMA SO OLD, SHE HONKED AT DINOSAURS!',
  'YO MAMA SO CHEAP, SHE RE-GIFTS STALE BREAD!',
  'YO MAMA SO LOST, SHE FLEW SOUTH FOR THE SUMMER!',
  'YO MAMA SO LOUD, THE GEESE FILED A NOISE COMPLAINT!',
  'YO MAMA SHOOTS LIKE YOU. AND THAT AIN\'T A COMPLIMENT!',
  'WHATEVER, MAN. YO MAMA!',
  'YO MAMA! THAT\'S IT. THAT\'S THE JOKE.',
  'YO MAMA SO SLOW, SHE NEEDS A SECOND CHANCE AT HER FIRST CHANCE!',
  'YO MAMA SO SHORT, SHE GOT BEAT UP BY A DUCKLING!',
];
import { loadout, shellSkin, FX_COLORS, TRASH_TALK } from './cosmetics.js';

// Block Shop arenas re-skin the backdrop (looks only).
const ARENA_THEME = { arena_neon: 'neon', arena_rain: 'rain', arena_rooftop: 'rooftop' };

const INK = '#1A1633';
const RESPECT_START = 100;
// Respect drain, penalties, point values and boss toughness come from cfg() (live settings).

// streak multiplier: 2x at 2 hits, +1x per extra 2 hits, capped by the maxMultiplier setting (10x by default)
const mult = streak => (streak >= 2 ? Math.min(cfg().maxMultiplier, 2 + Math.floor((streak - 2) / 2)) : 1);

export function createEngine({ canvas, getSave, setSave, onHud, onScreen }) {
  const ctx = canvas.getContext('2d');
  const bgC = document.createElement('canvas');
  const fgC = document.createElement('canvas');

  const e = {
    mode: 'title', W: 0, H: 0, DPR: 1, S: 1, L: {}, themeName: 'dusk',
    score: 0, round: 0, streak: 0, bestMult: 1, shells: 3, reloadT: 0, missRun: 0, transitioning: false,
    respect: RESPECT_START, whiffs: 0,
    geese: [], pend: [], carriers: [], bombs: [], smokes: [], parts: [], pops: [], bruiser: null,
    bursts: [], trails: [], bubbles: [], rings: [],
    track: [], queue: [], groupEsc: 0, groupWait: 0, roundEndT: 0, squads: {},
    boss: null, buff: null, taunt: null, banner: null, stageName: '',
    flash: 0, shake: 0, killTimes: [], lastMulti: -9, now: 0, ambientT: 0,
    aim: null, rs: null, hudKey: '', raf: 0, last: performance.now(),
    xh: createCrosshair('default'), cd: 0, bossT: 0, bruiserT: 0, tauntCd: 0, autoNextT: 0, summaryT: 0, duckLevel: false, bats: [], batT: 0,
    frenzy: false, revived: false, overKind: null, rain: [],
    shoutQ: [], shout: null,
    weapon: 'shotgun', ammo: {}, trigger: false, tommyT: 0, sprayT: 0, knives: [], knifeCd: 0, levelKind: null, reloadMax: 0,
  };

  const xhStyle = () => loadout().crosshair || XH_STYLES[rankIdx(getSave().life)];
  const wantTheme = () => {
    if (e.round < 1) return 'dusk';
    return ARENA_THEME[loadout().arena] || stageOf(e.round).theme;
  };
  // Frenzy (practice) never counts toward rank, high score, leaderboard or Bread Bucks.
  function bankRound(save) {
    if (!e.rs || e.frenzy) return;
    const add = Math.max(0, e.rs.pts - (e.rs.banked || 0));
    save.life += add; e.rs.banked = Math.max(e.rs.banked || 0, e.rs.pts); e.rs.counted = true;
  }

  const isBossRound = () => e.round % 5 === 0;
  const needed = () => Math.min(8, 6 + Math.floor((e.round - 1) / 4));
  const ts = () => (e.buff && e.buff.kind === 'slow' ? 0.4 : 1);
  const boost = () => (e.reloadT > 0 ? 1.1 : 1); // geese surge a little while you reload

  function layout() {
    e.L = {
      hudTop: 80, tray: 100,
      skyBot: e.H * 0.55, wallTop: e.H * 0.53, wallBot: e.H * 0.62, reedTop: e.H * 0.72,
      spawnY: e.H - 110,
    };
  }

  function resize() {
    e.DPR = Math.min(2, window.devicePixelRatio || 1);
    e.W = window.innerWidth; e.H = window.innerHeight;
    canvas.width = Math.round(e.W * e.DPR); canvas.height = Math.round(e.H * e.DPR);
    e.S = Math.max(0.72, Math.min(1.35, Math.min(e.W, e.H * 0.75) / 400));
    if (!e.xh.visible && e.xh.x === 0 && e.xh.y === 0) { e.xh.x = e.W / 2; e.xh.y = e.H / 2; }
    layout(); rebuildLayers();
    if (e.xh) { e.xh.x = Math.min(Math.max(e.xh.x, 0), e.W); e.xh.y = Math.min(Math.max(e.xh.y, 0), e.H); }
  }

  // park the crosshair in the middle of the sky so it's visible before the first tap
  function centerCrosshair() {
    e.xh.x = e.W / 2;
    e.xh.y = (e.L.hudTop + e.L.skyBot) / 2;
    e.xh.visible = true;
  }

  function rebuildLayers() {
    e.themeName = wantTheme();
    buildLayers(bgC, fgC, e.W, e.H, e.DPR, e.S, e.L, e.themeName);
  }

  // ---------- spawning ----------
  function spawnGoose(type, idx, opts = {}) {
    // Pace: geese get a little faster each level (paceRamp %), never more than paceCap % faster,
    // all scaled by the overall gameSpeed %. All three are live settings in the admin panel.
    // (Was +12% compounding per level, which made level 9 about 2.5x faster and felt too quick.)
    const c = cfg();
    const chaos = (c.gameSpeed / 100) * Math.min(1 + c.paceCap / 100, 1 + (c.paceRamp / 100) * Math.max(0, e.round - 1));
    // idx is the goose's slot in the 10-goose tracker; without it the round can never finish
    const g = makeGoose(type, e.W, e.H, e.L, e.round, { ...opts, idx, spdMult: (opts.spdMult || 1) * stageOf(e.round).spd * chaos });
    if (opts.squad) { g.squad = opts.squad; g.sqLead = !!opts.sqLead; }
    if (opts.conga) { g.conga = true; g.nextMove = 99; }
    e.geese.push(g);
    return g;
  }

  const SQUAD_NAMES = [
    { name: 'THE REED BOYZ', sub: 'NO WITNESSES' },
    { name: 'POND MAFIA', sub: 'SQUAD UP, ROLL OUT' },
    { name: 'CRUMB SQUAD', sub: 'SNACK AND VIOLENCE' },
    { name: 'THE FEATHER THREE', sub: 'CATCH US IF YOU CAN' },
    { name: 'GEESE GONE WILD', sub: 'CHAOS INCOMING' },
  ];

  function spawnGroup() {
    const left = e.queue.length;
    if (e.levelKind === 'swarm' || e.levelKind === 'conga') return spawnSpecial(left);
    let n = e.round === 1
      ? (Math.random() < 0.5 ? 1 : 2)
      : (Math.random() < 0.25 ? 1 : Math.random() < 0.65 ? 2 : 3);
    // concurrency cap grows slowly: 2 geese airborne at L1-3, 3 at L4-6 … up to 5
    const cap = Math.min(5, 2 + Math.floor((e.round - 1) / 3));
    const active = e.geese.filter(g => !g.ambient && g.state !== 'fall' && g.state !== 'gone').length + e.pend.length;
    const free = cap - active;
    if (left <= 0 || free <= 0) { e.groupWait = 0.25; return; }
    n = Math.min(n, left, free);
    const kinds = [];
    for (let i = 0; i < n; i++) kinds.push({ type: e.queue.shift(), idx: 10 - left + i });
    if (n === 1) {
      e.pend.push({ ...kinds[0], at: 0, opts: { bark: Math.random() < 0.6 } });
    } else if (n === 2) {
      kinds.forEach((k, i) => {
        const s = i ? -1 : 1;
        e.pend.push({ ...k, at: i * 0.15, opts: { x: e.W * (i ? 0.85 : 0.15), lean: s * rand(0.55, 0.75), side: s, bark: i === 0 } });
      });
    } else {
      const squad = SQUAD_NAMES[Math.floor(Math.random() * SQUAD_NAMES.length)];
      const sid = 'sq' + Math.floor(Math.random() * 1e9);
      const fromL = Math.random() < 0.5;
      kinds.forEach((k, i) => e.pend.push({
        ...k, at: i * 0.35, squad, sid,
        opts: {
          x: e.W * (0.2 + 0.3 * i), lean: (i - 1) * 0.5 + rand(-0.1, 0.1),
          side: i % 2 ? -1 : 1, bark: i === 1, squad: sid, sqLead: i === 0,
          spdMult: 1.15,
        },
      }));
      e.squads[sid] = { name: squad.name, sub: squad.sub, size: 3, killed: 0, escaped: 0, paid: false, at: e.now, fromL };
      e.banner = { text: 'AMBUSH!', sub: squad.name + ' · 3-GOOSE SQUAD · WIPE = +2,500', t: 0.9, short: true };
      sfx.bark('taunt');
    }
    e.groupEsc = 0;
    if (e.round >= 2 && Math.random() < 0.3) {
      const fromL = Math.random() < 0.5;
      e.carriers.push({
        x: fromL ? -60 : e.W + 60,
        y: e.L.hudTop + 40 + Math.random() * (e.L.skyBot - e.L.hudTop) * 0.35,
        t: 0, dx: (fromL ? 1 : -1) * Math.min(e.W, e.H) * 0.3 * 0.55,
      });
    }
  }

  // SWARM: a loose cloud of slower geese. CONGA LINE: geese flying single file on the same path.
  function spawnSpecial(left) {
    if (left <= 0) { e.groupWait = 0.25; return; }
    const active = e.geese.filter(g => !g.ambient && g.state !== 'fall' && g.state !== 'gone').length + e.pend.length;
    const swarm = e.levelKind === 'swarm';
    const n = Math.min(left, swarm ? 5 : 4, (swarm ? 7 : 5) - active);
    if (n <= 0) { e.groupWait = 0.3; return; }
    const x = e.W * rand(0.2, 0.8), lean = (x < e.W / 2 ? 1 : -1) * rand(0.35, 0.55);
    for (let i = 0; i < n; i++) {
      const k = { type: e.queue.shift(), idx: 10 - left + i };
      e.pend.push(swarm
        ? { ...k, at: i * 0.18, opts: { x: e.W * rand(0.12, 0.88), spdMult: 0.72, bark: i === 0 } }
        : { ...k, at: i * 0.42, opts: { x, lean, side: lean > 0 ? 1 : -1, spdMult: 0.85, conga: true, bark: i === 0 } });
    }
    e.groupEsc = 0;
  }

  function squadKill(g) {
    const sq = g.squad && e.squads[g.squad];
    if (!sq || sq.paid) return;
    sq.killed++;
    const alive = sq.size - sq.killed - sq.escaped;
    if (alive > 0) {
      // squadmates enrage: faster, worth more, taunt the player
      e.geese.forEach(o => {
        if (o.squad === g.squad && o.state !== 'fall' && o.state !== 'gone') {
          o.sp *= 1.35; o.rage = true; o.nextMove = 0;
          bark(o, 'juke', true);
          e.pops.push({ text: 'SQUAD RAGE!', x: o.x, y: o.y - 40 * e.S, t: 0, color: '#FF6FB5', size: 16 });
        }
      });
    }
    if (sq.killed >= sq.size && !sq.escaped) {
      sq.paid = true;
      e.rs.squads = (e.rs.squads || 0) + 1;
      addPts(2500, g.x, g.y - 50 * e.S, 'SQUAD WIPED ' + sq.name + ' +2,500', '#FF6FB5');
      for (let i = 0; i < 30; i++) e.parts.push({ k: 'gold', x: g.x, y: g.y, vx: rand(-320, 320) * e.S, vy: rand(-320, 140) * e.S, t: 0, life: 1 });
      e.flash = 0.22; e.shake = 0.3; sfx.boom(); sfx.pickup();
      e.rings.push({ x: g.x, y: g.y, t: 0 });
    }
  }

  function squadEscape(g) {
    const sq = g.squad && e.squads[g.squad];
    if (!sq || sq.paid) return;
    sq.escaped++;
    if (sq.escaped >= sq.size) e.squads[g.squad] = null;
  }

  function squadFormation(g, dt) {
    if (!g.squad || g.state !== 'fly' || g.type === 'speedster' || g.type === 'enforcer') return;
    const sq = e.squads[g.squad];
    if (!sq || sq.paid) return;
    const mates = e.geese.filter(o => o.squad === g.squad && o.state === 'fly');
    if (mates.length < 2) return;
    const lead = mates.find(o => o.sqLead) || mates[0];
    if (g !== lead) {
      // flock behavior: trail the leader with weave offsets
      const slot = (mates.indexOf(g)) * 0.5 + Math.sin(e.now * 4 + mates.indexOf(g) * 2.1) * 0.25;
      const tx = lead.x - lead.dir * (30 + slot * 46) * e.S;
      const ty = lead.y + Math.sin(e.now * 3.2 + mates.indexOf(g) * 2.6) * 26 * e.S;
      g.vx += (Math.sign(tx - g.x) * 0.9 - g.vx) * Math.min(1, dt * 2.4);
      g.vy += (Math.max(-0.8, Math.min(0.8, (ty - g.y) / (90 * e.S))) - g.vy) * Math.min(1, dt * 2.4);
      if (g.rage) { g.vx += (Math.random() - 0.5) * dt * 6; g.vy += (Math.random() - 0.5) * dt * 6; }
    }
  }

  function spawnBoss() {
    const bossCfg = BOSSES[Math.min(BOSSES.length - 1, (e.round / 5 - 1) | 0)];
    const per = cfg().bossHitsPerPart + Math.floor(e.round / 10) * 2;
    e.boss = {
      cfg: bossCfg, x: -120, y: e.H * 0.28, t: 0, stage: 0, per, shp: per, total: per * 3,
      done: 0, life: cfg().bossTime, dir: 1, ph: 0, bombT: 2, leaving: false, hitT: 0, dead: false, vy: 0,
    };
    sfx.honk(0, true); sfx.honk(0.15, true);
    e.bubbles.push({
      text: bossCfg.cop ? 'THIS IS MY BEAT!' : 'NOBODY TOUCHES MY CRUMBS!',
      anchor: () => e.boss && [e.boss.x + e.boss.dir * 50 * e.S * 1.8, e.boss.y - 40 * e.S * 1.8],
      t: 0, life: 1.8,
    });
  }

  function spawnBruiser() {
    const fromL = Math.random() < 0.5;
    e.bruiser = {
      x: fromL ? -140 : e.W + 140, y: e.L.hudTop + (e.L.skyBot - e.L.hudTop) * rand(0.3, 0.5),
      vx: (fromL ? 1 : -1) * Math.min(e.W, e.H) * 0.3 * 0.42, dir: fromL ? 1 : -1,
      hp: 3, ph: 0, t: 0, flash: 0, vy: 0,
    };
    sfx.honk(0, true);
    e.banner = { text: 'BRUISER!', sub: '3-SHOT BOUNTY · +' + fmt(cfg().points.bruiser), t: 0, short: true };
  }

  function moveBruiser(dt) {
    const b = e.bruiser;
    if (!b) return;
    b.t += dt; b.ph += dt * 10; b.flash = Math.max(0, b.flash - dt);
    b.x += b.vx * dt * ts() * boost();
    b.y += Math.sin(b.t * 2.2) * 26 * e.S * dt;
    if ((b.vx > 0 && b.x > e.W + 160) || (b.vx < 0 && b.x < -160)) { e.bruiser = null; showTaunt(); }
  }

  function hitBruiser(px, py) {
    const b = e.bruiser;
    b.hp--; b.flash = 0.18; sfx.armor();
    for (let i = 0; i < 8; i++) e.parts.push({ k: 'spark', x: px, y: py, vx: rand(-220, 220) * e.S, vy: rand(-220, 200) * e.S, t: 0, life: 0.4 });
    if (b.hp > 0) {
      e.pops.push({ text: 'BRUISER -1', x: px, y: py - 24 * e.S, t: 0, color: '#FFE08A', size: 18 });
      return;
    }
    for (let i = 0; i < 26; i++) e.parts.push({ k: 'gold', x: b.x, y: b.y, vx: rand(-340, 340) * e.S, vy: rand(-340, 160) * e.S, t: 0, life: 1 });
    e.pops.push({ text: 'BRUISER DOWN +' + fmt(cfg().points.bruiser), x: b.x, y: b.y - 40 * e.S, t: 0, color: '#FFC83D', size: 24 });
    e.rs.bruiser = 1; addPts(cfg().points.bruiser, b.x, b.y - 40 * e.S, null, '#FFC83D');
    sfx.boom(); e.flash = 0.25; e.shake = 0.3;
    e.bruiser = null;
  }

  // ---------- scoring / flow ----------
  function addPts(p, x, y, label, color) {
    e.score += p; e.rs.pts += p;
    const save = getSave();
    if (e.score > save.high) save.high = e.score;
    e.pops.push({ text: label || '+' + fmt(p) + '!', x, y, t: 0, color: color || '#FFC83D', size: label ? 18 : 28 });
  }

  function bark(g, kind, force) {
    if (!force && e.bubbles.length >= 2) return;
    if (e.bubbles.some(b => b.g === g)) return;
    const crewLine = e.crew && (kind === 'launch' || kind === 'juke') && Math.random() < 0.6;
    e.bubbles.push({ text: crewLine ? pick(e.crew.lines) : pick(BARKS[kind]), g, t: 0, life: 1.3 });
    sfx.bark(kind);
  }

  function flipAt(x, y) {
    let best = null, bd = 1e9;
    e.geese.forEach(g => {
      if (g.state === 'fall' || g.state === 'gone' || g.ambient) return;
      const d = Math.hypot(g.x - x, g.y - y);
      if (d < bd) { bd = d; best = g; }
    });
    if (best && bd < 300) best.flipT = 0.9;
  }

  function kill(g) {
    const juked = g.juke > 0;
    g.state = 'fall'; g.vy = -140 * e.S; g.stun = 0; g.roll = 0;
    for (let i = 0; i < 9; i++) e.parts.push({ k: 'feather', x: g.x, y: g.y, vx: rand(-120, 120) * e.S, vy: rand(-160, 20) * e.S, t: 0, life: rand(0.8, 1.4), r: rand(0, 6) });
    const fx = loadout().fx;
    if (fx) {
      const cols = FX_COLORS[fx];
      const n = fx === 'fx_paint' ? 7 : 16;
      for (let i = 0; i < n; i++) e.parts.push({ k: fx === 'fx_confetti' ? 'confetti' : fx === 'fx_bills' ? 'bill' : 'paint', c: pick(cols), x: g.x, y: g.y, vx: rand(-200, 200) * e.S, vy: rand(-260, 40) * e.S, t: 0, life: rand(0.9, 1.5), r: rand(0, 6), sz: rand(0.7, 1.3) });
    }
    if (rankIdx(getSave().life) >= 4) e.rings.push({ x: g.x, y: g.y, t: 0 });
    sfx.honk(0, rankIdx(getSave().life) >= 2);
    if (loadout().voice === 'voice_808') sfx.drop808();
    const p = Math.round(TYPES[g.type].pts * mult(e.streak) * (e.buff && e.buff.kind === 'fever' ? 2 : 1) * (e.levelKind === 'bats' ? BAT_BONUS : 1));
    addPts(p, g.x, g.y - 30 * e.S);
    e.rs.kills[g.type]++; e.rs.hits++;
    squadKill(g);
    if (g.idx >= 0) { e.track[g.idx] = 'h'; }
    e.bubbles = e.bubbles.filter(b => b.g !== g);
    if (juked) { e.rs.juke++; addPts(150, g.x, g.y + 18 * e.S, 'JUKE INTERCEPT! +150', '#7FD3E8'); }
    e.killTimes.push(e.now);
    e.killTimes = e.killTimes.filter(k => e.now - k <= 1);
    if (e.killTimes.length >= 2 && e.now - e.lastMulti > 1) {
      e.lastMulti = e.now; e.rs.multi++;
      addPts(200, e.W / 2, e.L.hudTop + 70 * e.S, (e.killTimes.length >= 3 ? 'TRIPLE' : 'DOUBLE') + ' TAP-OUT +200', '#FF6FB5');
    }
  }

  function damage(g) {
    if (g.type === 'armored' && g.hp === 2) {
      g.hp = 1; g.stun = 0.6; g.recover = 1.6; g.juke = 0; e.rs.armor++; sfx.armor();
      for (let i = 0; i < 10; i++) e.parts.push({ k: 'spark', x: g.x, y: g.y, vx: rand(-220, 220) * e.S, vy: rand(-220, 200) * e.S, t: 0, life: 0.4 });
      e.parts.push({ k: 'hat', x: g.x + g.dir * 30 * e.S, y: g.y - 26 * e.S, vx: rand(-60, 60) * e.S, vy: -200 * e.S, t: 0, life: 1.2, r: 0 });
      const p = Math.round(100 * mult(e.streak));
      addPts(p, g.x, g.y - 30 * e.S, 'ARMOR SHATTERED +' + fmt(p), '#F4F1E8');
      return;
    }
    kill(g);
  }

  function escaped(g) {
    g.state = 'gone';
    e.bubbles = e.bubbles.filter(b => b.g !== g);
    if (g.ambient) return;
    squadEscape(g);
    if (g.idx >= 0) e.track[g.idx] = 'm';
    e.groupEsc++;
    if (!isBossRound() && !e.frenzy) {
      e.respect = Math.max(0, e.respect - cfg().respectEscape);
      e.pops.push({ text: '-' + cfg().respectEscape + ' RESPECT', x: g.x, y: Math.max(e.L.hudTop + 30, g.y), t: 0, color: '#FF4D4D', size: 16 });
      if (e.respect <= 0 && e.mode === 'play') gameOver('The block turned on you. Respect hit zero.');
    }
  }

  function showTaunt(force) {
    if (!e.taunt && (force || e.tauntCd <= 0)) {
      e.tauntCd = e.duckLevel ? 3.2 : 5;
      // pops out from a different side every time, and sometimes it's a yo mama joke
      const sides = TAUNT_SIDES.filter(s => s !== e.lastTauntSide);
      const side = pick(sides); e.lastTauntSide = side;
      const yoMama = e.duckLevel || Math.random() < (e.round >= cfg().hecklerFromLevel ? 0.5 : 0.35);
      const line = yoMama ? pick(YO_MAMA)
        : loadout().voice === 'voice_trash' && Math.random() < 0.75 ? pick(TRASH_TALK) : pick(BARKS.taunt);
      // later levels: the yo mama heckler can be shot for big bonus points (hard: small target, he ducks)
      const bounty = yoMama && (e.duckLevel || e.round >= cfg().hecklerFromLevel) && e.mode === 'play' && !isBossRound();
      // Duck Hunt level: he only shows his head for a short window, so you have to be quick.
      e.taunt = { t: 0, dur: e.duckLevel ? 2.5 : yoMama ? (bounty ? 3.6 : 3.2) : 2.1, line, side, slot: Math.random(), bounty };
      if (bounty) sfx.bark('taunt');
      sfx.laugh(); sfx.bark('taunt');
    }
  }

  function startReload() {
    if (e.reloadT > 0) return;
    e.reloadT = e.reloadMax = W().reload;
    if (e.missRun >= 3) { showTaunt(); e.missRun = 0; } else sfx.laugh();
  }

  function smokePuff(x, y) {
    e.smokes.push({ x, y, t: 0, life: 1.4, r: 34 * e.S, seed: Math.random() * 6 });
  }

  function grantBuff(c) {
    const k = pick(Object.keys(POWERUPS));
    e.buff = { kind: k, t: POWERUPS[k].dur, dur: POWERUPS[k].dur };
    sfx.pickup(); e.reloadT = 0;
    if (k === 'fever') e.shells = W().max;
    e.pops.push({ text: POWERUPS[k].label + '!', x: c.x, y: c.y + 30 * e.S, t: 0, color: '#FFE08A', size: 20 });
  }

  // ---------- firing ----------
  // Heckler is worth double on the Duck Hunt level.
  const hecklerPts = () => cfg().points.heckler * (e.duckLevel ? 2 : 1);
  // Shot the yo mama heckler: big bonus, scaled by the streak multiplier.
  function hitHeckler(tz) {
    tz.hit = true;
    e.streak++; e.bestMult = Math.max(e.bestMult || 1, mult(e.streak));
    const pts = Math.round(hecklerPts() * mult(e.streak));
    e.score += pts; if (e.rs) e.rs.pts += pts;
    const { x, y } = tz.head;
    e.pops.push({ text: '+' + pts.toLocaleString(), x, y: y - 30 * e.S, t: 0, color: '#FFE14D', size: 34 });
    e.pops.push({ text: e.duckLevel ? 'DUCK BUSTED!' : 'MAMA DEFENDED!', x, y: y + 10 * e.S, t: 0, color: '#FF4FA3', size: 22 });
    if (e.rs) e.rs.ducks = (e.rs.ducks || 0) + 1;
    for (let i = 0; i < 22; i++) e.parts.push({ k: 'feather', x, y, vx: rand(-260, 260) * e.S, vy: rand(-300, 60) * e.S, t: 0, life: rand(0.8, 1.4), r: rand(0, 6) });
    for (let i = 0; i < 10; i++) e.parts.push({ k: 'gold', x, y, vx: rand(-200, 200) * e.S, vy: rand(-260, -60) * e.S, t: 0, life: 0.9 });
    e.rings.push({ x, y, t: 0 });
    e.shake = 0.25; e.flash = 0.15;
    sfx.honk(0, true); sfx.laugh();
    buzz(60);
    tz.line = pick(['AIGHT, AIGHT! LEAVE MY MAMA OUT OF IT!', 'OW! I TAKE IT BACK!', 'NOT IN FRONT OF MY CREW!', 'MY MAMA GONNA HEAR ABOUT THIS!']);
    tz.t = Math.max(tz.t, tz.dur - 1.1); // he ducks out after one last word
  }

  // ---------- weapons ----------
  const W = () => WEAPONS[e.weapon] || WEAPONS.shotgun;
  const isFever = () => (e.buff && e.buff.kind === 'fever') || e.frenzy;
  function setWeapon(id) {
    if (!WEAPONS[id] || id === e.weapon || !unlockedWeapons(getSave().best).includes(id)) return false;
    e.ammo[e.weapon] = e.reloadT > 0 ? 0 : e.shells;   // each weapon keeps its own ammo
    e.weapon = id; e.trigger = false; e.sprayT = 0;
    e.shells = e.ammo[id] == null ? WEAPONS[id].max : e.ammo[id];
    e.reloadT = 0; e.reloadMax = 0;
    if (e.shells <= 0) startReload();
    sfx.reload();
    if (e.mode === 'play') e.pops.push({ text: WEAPONS[id].name, x: e.W / 2, y: e.H - e.L.tray - 40 * e.S, t: 0, color: '#FFC83D', size: 20 });
    return true;
  }
  function refillAll() {
    e.ammo = {}; WEAPON_ORDER.forEach(w => { e.ammo[w] = WEAPONS[w].max; });
    e.shells = W().max; e.reloadT = 0; e.reloadMax = 0; e.trigger = false; e.sprayT = 0; e.knives = [];
  }

  // Everything a shot can hit at one point: geese (nearest, or all in range with Scatter), the yo
  // mama heckler, power-up carriers, the Bruiser and boss weak spots.
  // ---------- Bat levels: bats land on the lens and block your view ----------
  const BAT_BONUS = 1.5;
  function spawnBat() {
    const S = e.S, top = e.L.hudTop + 50 * S, bot = e.H - e.L.tray - 60 * S;
    let tx = 0, ty = 0;
    for (let k = 0; k < 8; k++) { // try not to stack on another bat
      tx = rand(60 * S, e.W - 60 * S); ty = rand(top, top + (bot - top) * 0.8);
      if (!e.bats.some(b => Math.hypot(b.tx - tx, b.ty - ty) < 120 * S)) break;
    }
    const fromLeft = Math.random() < 0.5;
    const sx = fromLeft ? -80 * S : e.W + 80 * S, sy = rand(top, bot);
    e.bats.push({ x: sx, y: sy, sx, sy, tx, ty, state: 'in', t: 0,
      life: rand(4, 6.5), size: rand(110, 160) * S, seed: Math.random() * 6, rot: rand(-0.35, 0.35) });
    sfx.woosh();
  }
  function updateBats(dt) {
    if (e.levelKind === 'bats' && e.rs && !e.rs.done && !e.transitioning) {
      e.batT -= dt;
      const max = e.round >= 18 ? 3 : 2;
      if (e.batT <= 0) { if (e.bats.filter(b => b.state !== 'out').length < max) spawnBat(); e.batT = rand(1.8, 3.2); }
    }
    e.bats.forEach(b => {
      b.t += dt;
      if (b.state === 'in') {
        const k = Math.min(1, b.t / 0.55), ez = 1 - (1 - k) ** 3;
        b.x = b.sx + (b.tx - b.sx) * ez; b.y = b.sy + (b.ty - b.sy) * ez - Math.sin(k * Math.PI) * 60 * e.S;
        if (k >= 1) { b.state = 'stuck'; b.t = 0; e.shake = Math.max(e.shake, 0.08); sfx.clink(); }
      } else if (b.state === 'stuck') {
        b.x = b.tx + Math.sin(e.now * 1.3 + b.seed) * 3 * e.S; b.y = b.ty + Math.cos(e.now * 1.1 + b.seed) * 2 * e.S;
        if (b.t > b.life) { b.state = 'out'; b.t = 0; }
      } else {
        b.y -= 520 * e.S * dt; b.x += (b.x < e.W / 2 ? -1 : 1) * 260 * e.S * dt;
      }
    });
    e.bats = e.bats.filter(b => !(b.state === 'out' && (b.y < -150 * e.S || b.t > 2)));
  }
  function batAt(px, py) {
    for (let i = e.bats.length - 1; i >= 0; i--) {
      const b = e.bats[i];
      if (b.state === 'out' || (b.state === 'in' && b.t < 0.3)) continue;
      const dx = (px - b.x) / (b.size * 0.62), dy = (py - b.y) / (b.size * 0.4);
      if (dx * dx + dy * dy <= 1) return b;
    }
    return null;
  }
  function shooBat(b) {
    b.state = 'out'; b.t = 0;
    sfx.clink(); sfx.woosh();
    e.pops.push({ text: 'SHOO!', x: b.x, y: b.y - b.size * 0.3, t: 0, color: '#C9C3E6', size: 18 });
  }
  function drawBats() {
    e.bats.forEach(b => {
      const s = b.size, stuck = b.state === 'stuck';
      ctx.save();
      if (stuck) { // smudge on the lens around a landed bat
        const gr = ctx.createRadialGradient(b.x, b.y, s * 0.2, b.x, b.y, s * 0.95);
        gr.addColorStop(0, 'rgba(10,6,18,.45)'); gr.addColorStop(1, 'rgba(10,6,18,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(b.x, b.y, s * 0.95, 0, 7); ctx.fill();
      }
      ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      const flap = stuck ? 0.15 + Math.sin(e.now * 2.5 + b.seed) * 0.08 : Math.sin(e.now * 26 + b.seed);
      ctx.fillStyle = '#1A1222'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round';
      [-1, 1].forEach(sd => {
        const wy = -s * 0.32 * flap;
        ctx.beginPath(); ctx.moveTo(sd * s * 0.08, -s * 0.06);
        ctx.quadraticCurveTo(sd * s * 0.35, wy - s * 0.28, sd * s * 0.78, wy - s * 0.06);
        ctx.quadraticCurveTo(sd * s * 0.66, wy + s * 0.16, sd * s * 0.52, wy + s * 0.1);
        ctx.quadraticCurveTo(sd * s * 0.44, wy + s * 0.26, sd * s * 0.3, wy + s * 0.14);
        ctx.quadraticCurveTo(sd * s * 0.2, wy + s * 0.26, sd * s * 0.06, s * 0.14);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(120,90,150,.5)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(sd * s * 0.1, -s * 0.04); ctx.lineTo(sd * s * 0.52, wy + s * 0.08);
        ctx.moveTo(sd * s * 0.1, -s * 0.04); ctx.lineTo(sd * s * 0.3, wy + s * 0.12); ctx.stroke();
        ctx.strokeStyle = INK; ctx.lineWidth = 3;
      });
      ctx.beginPath(); ctx.ellipse(0, s * 0.02, s * 0.14, s * 0.2, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.1, -s * 0.22); ctx.lineTo(-s * 0.07, -s * 0.38); ctx.lineTo(-s * 0.02, -s * 0.26);
      ctx.lineTo(s * 0.02, -s * 0.26); ctx.lineTo(s * 0.07, -s * 0.38); ctx.lineTo(s * 0.1, -s * 0.22); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -s * 0.18, s * 0.11, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FF3B3B';
      [-1, 1].forEach(sd => { ctx.beginPath(); ctx.arc(sd * s * 0.045, -s * 0.2, s * 0.024, 0, 7); ctx.fill(); });
      ctx.fillStyle = '#F4F1E8';
      [-1, 1].forEach(sd => { ctx.beginPath(); ctx.moveTo(sd * s * 0.03, -s * 0.12); ctx.lineTo(sd * s * 0.018, -s * 0.085); ctx.lineTo(sd * s * 0.006, -s * 0.12); ctx.fill(); });
      ctx.restore();
    });
  }

  function strike(px, py, R, multi) {
    // A bat on the lens soaks up the shot: it flaps off, nothing behind it gets hit.
    const bat = batAt(px, py);
    if (bat) { shooBat(bat); return { hit: 0, neutral: true, whiff: null }; }
    const near = [];
    e.geese.forEach(g => {
      if ((g.state === 'rise' || g.state === 'fly' || g.state === 'escape' || g.state === 'divert') && !g.ambient) {
        const d = Math.hypot(g.x - px, g.y - py);
        if (d <= R) near.push([d, g]);
      }
    });
    near.sort((a, b) => a[0] - b[0]);
    if (!multi) near.length = Math.min(near.length, 1);
    let hit = 0, neutral = false, whiff = null;
    near.forEach(([, g]) => {
      if (g.iframe > 0) { whiff = whiff || { g, text: 'WHIFFED!' }; return; }
      if (g.type === 'enforcer' && g.dash > 0 && g.stagger <= 0 && (px - g.x) * g.dir > -6 * e.S) {
        whiff = whiff || { g, text: 'SHADES DEFLECT!' }; sfx.clink();
        for (let i = 0; i < 6; i++) e.parts.push({ k: 'spark', x: g.x + g.dir * 30 * e.S, y: g.y - 12 * e.S, vx: rand(-200, 200) * e.S, vy: rand(-200, 100) * e.S, t: 0, life: 0.3 });
        g.deflects = g.deflects.filter(t => e.now - t < 0.9); g.deflects.push(e.now);
        if (g.deflects.length >= 2) {
          g.stagger = 0.9; g.dash = 0; g.deflects = [];
          e.pops.push({ text: 'STAGGERED!', x: g.x, y: g.y - 40 * e.S, t: 0, color: '#FFE08A', size: 20 });
        }
        return;
      }
      hit++; damage(g);
    });
    hit += strikeExtras(px, py);
    if (e.boss && !e.boss.dead && !e.boss.leaving) {
      const k = e.S * 1.8, st = STAGES[e.boss.stage];
      const wx = e.boss.x + e.boss.dir * st[2] * k, wy = e.boss.y + st[3] * k;
      if (Math.hypot(wx - px, wy - py) <= st[4] * k * 1.25) { hitBoss(wx, wy); hit++; }
      else if (Math.hypot(e.boss.x + e.boss.dir * 10 * k - px, e.boss.y - py) <= 60 * k) {
        neutral = true; sfx.clink();
        e.pops.push({ text: 'HIT THE ' + st[1] + '!', x: px, y: py - 20 * e.S, t: 0, color: '#F4F1E8', size: 16 });
      }
    }
    return { hit, neutral, whiff };
  }
  function strikeExtras(px, py, skip) {
    let hit = 0;
    const tz = e.taunt;
    if (tz && tz.bounty && !tz.hit && tz.head && tz.head.out && Math.hypot(tz.head.x - px, tz.head.y - py) <= tz.head.r) { hit++; hitHeckler(tz); }
    for (let i = e.carriers.length - 1; i >= 0; i--) {
      const c = e.carriers[i];
      if (Math.hypot(c.x - px, c.y - py) <= 50 * e.S) { e.carriers.splice(i, 1); grantBuff(c); hit++; }
    }
    if (!skip && e.bruiser && Math.hypot(e.bruiser.x - px, e.bruiser.y - py) <= 66 * e.S) { hitBruiser(px, py); hit++; }
    return hit;
  }

  // A real miss: points, Respect and streak. Returns true if it ended the run.
  function missAt(px, py, whiff) {
    const bm = e.bombs.find(d => Math.hypot(d.x - px, d.y - py) <= 34 * e.S);
    if (bm) {
      e.bombs.splice(e.bombs.indexOf(bm), 1); smokePuff(bm.x, bm.y); noise_burst();
      e.pops.push({ text: 'DECOY!', x: px, y: py - 20 * e.S, t: 0, color: '#FF6FB5', size: 22 });
    } else if (whiff) {
      e.pops.push({ text: whiff.text, x: px, y: py - 20 * e.S, t: 0, color: '#7FD3E8', size: 20 });
      sfx.woosh(); bark(whiff.g, 'juke', true);
    } else {
      e.pops.push({ text: 'MISS', x: px, y: py - 20 * e.S, t: 0, color: '#F4F1E8', size: 20 });
    }
    // high-stakes whiff: -250 points and Respect damage
    const pen = cfg().whiffPenalty;
    e.score = Math.max(0, e.score - pen); e.rs.pts = Math.max(0, e.rs.pts - pen); e.whiffs++;
    if (pen > 0) e.pops.push({ text: '-' + fmt(pen) + ' WHIFF', x: px, y: py + 8 * e.S, t: 0, color: '#FF4D4D', size: 18 });
    sfx.whiff(); buzz([30, 40, 30]);
    e.streak = 0; e.missRun++;
    if (!isBossRound() && !e.frenzy) {
      e.respect = Math.max(0, e.respect - cfg().respectWhiff);
      if (e.respect <= 0) { gameOver('The block flipped on you. Respect hit zero.'); return true; }
    }
    flipAt(px, py);
    if (e.missRun >= 3) showTaunt();
    return false;
  }

  function outOfAmmo(px, py, rawY, isTouch) {
    if (e.reloadT > 0 || (e.shells <= 0 && !isFever())) {
      sfx.dry();
      e.pops.push({ text: e.reloadT > 0 ? 'RELOADING…' : 'EMPTY', x: px, y: py - 30 * e.S, t: 0, color: '#F4F1E8', size: 16 });
      triggerCrosshairShot(e.xh, px, rawY, !!isTouch, 'miss');
      return true;
    }
    return false;
  }

  function fire(px, py, isTouch) {
    if (e.mode !== 'play') {
      // taps during the resume countdown still move the reticle so aiming never feels dead
      if (e.mode === 'countdown') {
        e.xh.x = px; e.xh.y = py + (isTouch ? e.xh.fingerOffsetY : 0); e.xh.visible = true;
      }
      return;
    }
    audioOn();
    e.xh.style = xhStyle();
    const rawY = py;
    if (isTouch) py += e.xh.fingerOffsetY;
    if (e.weapon === 'tommy') { e.trigger = true; e.tommyT = WEAPONS.tommy.rate; tommyShot(px, py, rawY, isTouch); return; }
    if (e.weapon === 'knife') { throwKnife(px, py, rawY, isTouch); return; }
    if (outOfAmmo(px, py, rawY, isTouch)) return;
    const fever = isFever();
    if (!fever) e.shells--;
    sfx.blast(); e.flash = 0.1; e.shake = 0.12;
    const save = getSave();
    const style = mult(e.streak) >= 8 ? 'fire' : ['basic', 'snap', 'chain', 'chain', 'chain'][rankIdx(save.life)];
    e.bursts.push({ x: px, y: py, t: 0, style });
    if (mult(e.streak) >= 8 || shellSkin()) e.trails.push({ x: px, y: py, t: 0 });
    const scatter = e.buff && e.buff.kind === 'scatter';
    const { hit, neutral, whiff } = strike(px, py, 44 * e.S * (scatter ? 2.6 : 1), scatter);
    if (hit) {
      buzz(18);
      e.streak += hit; e.missRun = 0;
      if (!fever) e.shells = Math.min(W().max, e.shells + 1);
      e.bestMult = Math.max(e.bestMult, mult(e.streak));
    } else if (!neutral) {
      if (missAt(px, py, whiff)) return;
    }
    if (!fever && e.shells <= 0) startReload();
    else if (e.respect <= RESPECT_START * 0.3 && e.respect > 0 && Math.random() < 0.5) showTaunt();
    triggerCrosshairShot(e.xh, px, rawY, !!isTouch, hit ? 'hit' : (neutral || whiff) ? 'parry' : 'miss');
  }

  // Tommy Gun: one small, quick shot. Hits score normally but don't build the multiplier;
  // misses cost nothing. Held trigger keeps firing from update().
  function tommyShot(px, py, rawY, isTouch) {
    if (outOfAmmo(px, py, rawY, isTouch)) { e.trigger = false; return; }
    if (!isFever()) e.shells--;
    sfx.tommy(); e.flash = 0.04; e.shake = 0.05;
    const jx = px + rand(-8, 8) * e.S, jy = py + rand(-8, 8) * e.S; // a little spray
    e.bursts.push({ x: jx, y: jy, t: 0.15, style: 'basic' });
    e.trails.push({ x: jx, y: jy, t: 0.12 });
    const keep = e.streak;
    const { hit } = strike(jx, jy, WEAPONS.tommy.radius * e.S, false);
    e.streak = keep;
    if (hit) { buzz(8); e.missRun = 0; }
    if (!isFever() && e.shells <= 0) { e.trigger = false; startReload(); }
    triggerCrosshairShot(e.xh, px, rawY, !!isTouch, hit ? 'hit' : 'miss');
  }

  // Butter Knife: thrown from the bottom of the screen through the tap point and beyond.
  function throwKnife(px, py, rawY, isTouch) {
    if ((e.knifeCd || 0) > 0) return;
    if (outOfAmmo(px, py, rawY, isTouch)) return;
    if (!isFever()) e.shells--;
    e.knifeCd = WEAPONS.knife.cooldown;
    const ox = e.W / 2, oy = e.H - e.L.tray;
    const ang = Math.atan2(py - oy, px - ox);
    const sp = WEAPONS.knife.speed * e.S;
    const kn = { x: ox, y: oy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, spin: 0, hits: new Set(), n: 0, tx: px, ty: py, extras: false };
    e.knives.push(kn);
    sfx.woosh();
    // a goose that sees it coming dodges once (not the conga line: that's the knife's whole point)
    e.geese.forEach(g => {
      if (g.state !== 'fly' || g.conga || g.dodged || g.ambient) return;
      const rx = g.x - ox, ry = g.y - oy;
      const along = rx * Math.cos(ang) + ry * Math.sin(ang);
      const off = Math.abs(-rx * Math.sin(ang) + ry * Math.cos(ang));
      if (along > 0 && off < 40 * e.S && along / sp > 0.12 && Math.random() < 0.6) {
        g.dodged = true; rot(g, (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2); g.boost = 0.35; g.juke = 0.35; g.flipT = 0.9;
        e.pops.push({ text: 'DODGE!', x: g.x, y: g.y - 30 * e.S, t: 0, color: '#7FD3E8', size: 16 });
      }
    });
    triggerCrosshairShot(e.xh, px, rawY, !!isTouch, 'hit');
  }
  function updateKnives(dt) {
    if ((e.knifeCd || 0) > 0) e.knifeCd -= dt;
    for (let i = e.knives.length - 1; i >= 0; i--) {
      const kn = e.knives[i];
      // move in small steps so a fast knife can't skip over a goose
      const steps = 3;
      for (let s = 0; s < steps; s++) {
        kn.x += kn.vx * dt / steps; kn.y += kn.vy * dt / steps;
        e.geese.forEach(g => {
          if (kn.hits.has(g) || g.ambient || !(g.state === 'rise' || g.state === 'fly' || g.state === 'escape' || g.state === 'divert')) return;
          if (Math.hypot(g.x - kn.x, g.y - kn.y) > WEAPONS.knife.radius * e.S) return;
          if (g.iframe > 0) return;
          kn.hits.add(g); kn.n++;
          damage(g); // the knife cuts through shades and keeps going
          e.streak++; e.missRun = 0; e.bestMult = Math.max(e.bestMult, mult(e.streak));
          if (!isFever()) e.shells = Math.min(WEAPONS.knife.max, e.shells + 1);
          if (kn.n >= 2) {
            const bonus = 500 * (kn.n - 1);
            e.score += bonus; e.rs.pts += bonus;
            e.pops.push({ text: 'KEBAB x' + kn.n + ' +' + fmt(bonus), x: g.x, y: g.y - 50 * e.S, t: 0, color: '#FFE14D', size: 22 });
          }
        });
        if (!kn.extras) { const h = strikeExtras(kn.x, kn.y, true); if (h) { kn.extras = true; kn.n += h; } }
        if (e.boss && !e.boss.dead && !e.boss.leaving && !kn.boss) {
          const k = e.S * 1.8, st = STAGES[e.boss.stage];
          const wx = e.boss.x + e.boss.dir * st[2] * k, wy = e.boss.y + st[3] * k;
          if (Math.hypot(wx - kn.x, wy - kn.y) <= st[4] * k * 1.25) { kn.boss = true; kn.n++; hitBoss(wx, wy); }
        }
        if (e.bruiser && !kn.bruiser && Math.hypot(e.bruiser.x - kn.x, e.bruiser.y - kn.y) <= 66 * e.S) { kn.bruiser = true; kn.n++; hitBruiser(kn.x, kn.y); }
      }
      kn.spin += dt * 18;
      if (kn.x < -60 || kn.x > e.W + 60 || kn.y < -60) {
        e.knives.splice(i, 1);
        if (!kn.n && e.mode === 'play') missAt(kn.tx, kn.ty, null);
        if (e.mode === 'play' && !isFever() && e.shells <= 0 && !e.knives.length) startReload();
      }
    }
    if (e.weapon === 'knife' && !isFever() && e.shells <= 0 && !e.knives.length && e.reloadT <= 0) startReload();
  }

  function noise_burst() { sfx.boom(); }

  function buzz(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch { /* vibration unsupported */ }
  }

  function hitBoss(x, y) {
    const b = e.boss, st = STAGES[b.stage];
    b.shp--; b.done++; b.hitT = 0.15; sfx.armor();
    for (let i = 0; i < 6; i++) e.parts.push({ k: 'spark', x, y, vx: rand(-180, 180) * e.S, vy: rand(-180, 100) * e.S, t: 0, life: 0.35 });
    if (b.shp > 0) { e.pops.push({ text: st[1] + ' -1', x, y: y - 20 * e.S, t: 0, color: '#FFE08A', size: 16 }); return; }
    b.stage++; b.shp = b.per;
    if (b.stage < 3) {
      e.pops.push({ text: st[1] + ' BROKEN!', x, y: y - 30 * e.S, t: 0, color: '#FFC83D', size: 22 });
      e.shake = 0.2;
      for (let i = 0; i < 12; i++) e.parts.push({ k: st[0] === 'chain' ? 'silver' : 'shard', x, y, vx: rand(-260, 260) * e.S, vy: rand(-260, 80) * e.S, t: 0, life: 0.9 });
      return;
    }
    b.dead = true; b.vy = -120 * e.S; e.rs.boss = 1; sfx.boom(); buzz([60, 40, 120]); e.flash = 0.35; e.shake = 0.4; e.bombs = [];
    for (let i = 0; i < 40; i++) e.parts.push({ k: 'gold', x: b.x, y: b.y, vx: rand(-380, 380) * e.S, vy: rand(-380, 200) * e.S, t: 0, life: 1.1 });
    addPts(TYPES.boss.pts, b.x, b.y - 60 * e.S, 'BOSS TAKEDOWN +' + fmt(TYPES.boss.pts), '#FFC83D');
    e.roundEndT = 1.6;
  }

  // ---------- movement ----------
  function rot(g, a) {
    const c = Math.cos(a), s = Math.sin(a), vx = g.vx * c - g.vy * s;
    g.vy = g.vx * s + g.vy * c; g.vx = vx;
  }

  function evade(g) {
    if (g.conga) { g.nextMove = g.t + 99; return; } // conga lines hold formation
    const t = g.type;
    if (t === 'speedster') {
      g.roll = 0.5; g.juke = 0.5; g.flipT = 0.9; sfx.woosh();
      if (Math.random() < 0.3) bark(g, 'juke');
      g.nextMove = g.t + rand(1, 1.8);
      return;
    }
    if (t === 'enforcer') return;
    const r = Math.random();
    if (t === 'armored' || r < 0.45) { rot(g, rand(-0.45, 0.45)); g.nextMove = g.t + rand(0.4, 0.7); return; }
    if (r < 0.7) { rot(g, (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2); g.juke = 0.35; g.flipT = 0.9; smokePuff(g.x, g.y + 10 * e.S); sfx.woosh(); }
    else if (r < 0.88) { g.brake = 0.28; g.juke = 0.45; g.flipT = 0.9; sfx.boing(); }
    else { g.vx *= 0.6; g.vy = 1; const m = Math.hypot(g.vx, g.vy); g.vx /= m; g.vy /= m; g.fake = 0.35; g.juke = 0.55; g.flipT = 0.9; sfx.woosh(); }
    if (Math.random() < 0.25) bark(g, 'juke');
    g.nextMove = g.t + rand(0.55, 1.05);
  }

  function moveGoose(g, dt, boostV) {
    g.t += dt; g.ph += dt * (g.type === 'speedster' ? 20 : 13);
    if (g.flipT != null) { g.flipT -= dt; if (g.flipT <= 0) g.flipT = null; }
    squadFormation(g, dt);
    if (g.state === 'fall') { g.vy += 900 * e.S * dt; g.y += g.vy * dt; g.rot += dt * 7 * g.dir; if (g.y > e.H + 80) g.state = 'gone'; return; }
    g.juke = Math.max(0, g.juke - dt);
    if (g.roll > 0) { g.roll = Math.max(0, g.roll - dt); const p = 0.5 - g.roll; g.iframe = p > 0.17 && p < 0.33 ? 1 : 0; } else g.iframe = 0;
    if (g.stagger > 0) { g.stagger -= dt; return; }
    if (g.stun > 0) {
      g.stun -= dt;
      if (g.stun <= 0 && g.recover > 0) { g.state = 'divert'; g.vx = g.dir * 0.5; g.vy = 0.86; g.k = 1.7; }
      return;
    }
    const m = 40 * e.S;
    if (g.state === 'rise') {
      if (g.y < e.L.reedTop - 30 * e.S) { g.state = 'fly'; if (g.barkOnEmerge) bark(g, 'launch'); }
    } else if (g.state === 'divert') {
      if (g.y > e.L.spawnY + 20 * e.S || g.x < -80 || g.x > e.W + 80) { escaped(g); return; }
    } else if (g.state === 'fly') {
      if (g.t > g.nextMove) evade(g);
      g.k = 1;
      if (g.brake > 0) { g.brake -= dt; g.k = 0.1; if (g.brake <= 0) { g.vy = -0.9; g.vx = Math.sign(g.vx || 1) * 0.45; g.boost = 0.5; } }
      if (g.boost > 0) { g.boost -= dt; g.k = 1.4; }
      if (g.fake > 0) { g.fake -= dt; g.k = 1.3; if (g.fake <= 0) { g.vy = -0.95; g.vx = Math.sign(g.vx || 1) * 0.3; } }
      if (g.type === 'speedster') {
        g.base += g.vy * g.sp * dt; g.y = g.base + Math.sin(g.t * 6) * 34 * e.S;
        if (g.base < e.L.hudTop + 50 * e.S) g.vy = Math.abs(g.vy);
        if (g.base > e.L.skyBot - 60 * e.S) g.vy = -Math.abs(g.vy);
        g.x += g.vx * g.sp * dt * boostV;
        if ((g.vx > 0 && g.x > e.W + 80) || (g.vx < 0 && g.x < -80)) escaped(g);
        return;
      }
      if (g.type === 'enforcer') {
        if (g.dash > 0) { g.dash -= dt; g.k = 2.3; if (g.dash <= 0) g.cruise = rand(1, 1.8); }
        else {
          g.cruise -= dt;
          if (Math.random() < dt * 1.2) rot(g, rand(-0.6, 0.6));
          if (g.cruise <= 0) {
            g.dash = 0.75;
            const tx = e.W * rand(0.2, 0.8), ty = e.L.hudTop + (e.L.skyBot - e.L.hudTop) * rand(0.2, 0.8);
            const ang = Math.atan2(ty - g.y, tx - g.x); g.vx = Math.cos(ang); g.vy = Math.sin(ang);
            sfx.woosh();
          }
        }
      }
      if (g.x < m) g.vx = Math.abs(g.vx); if (g.x > e.W - m) g.vx = -Math.abs(g.vx);
      if (g.y < e.L.hudTop + 30 * e.S) g.vy = Math.abs(g.vy);
      if (g.y > e.L.skyBot && !(g.fake > 0)) g.vy = -Math.abs(g.vy);
      const v = Math.hypot(g.vx, g.vy) || 1; g.vx /= v; g.vy /= v;
      if (g.t > g.life) { g.state = 'escape'; g.vy = -0.95; g.vx *= 0.3; g.k = 1.5; if (Math.random() < 0.5) bark(g, 'juke'); }
    } else if (g.state === 'escape') {
      if (g.y < -80 || g.x < -100 || g.x > e.W + 100) { escaped(g); return; }
    }
    g.x += g.vx * g.sp * g.k * dt * boostV;
    g.y += g.vy * g.sp * g.k * dt * boostV;
    if (Math.abs(g.vx) > 0.05) g.dir = g.vx >= 0 ? 1 : -1;
  }

  function moveBoss(dt) {
    const b = e.boss;
    b.t += dt; b.ph += dt * 9; b.hitT = Math.max(0, b.hitT - dt);
    if (b.dead) { b.vy += 700 * e.S * dt; b.y += b.vy * dt; return; }
    if (b.leaving) {
      b.y -= 260 * e.S * dt;
      if (b.y < -220) { e.boss = null; gameOver(b.cfg.name.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()) + ' got away with the crumbs.', 'round'); }
      return;
    }
    const reach = Math.max(0, Math.min(e.W * 0.3, e.W / 2 - 78 * e.S * 1.8)); // keep the head and weak spots on screen
    const tx = e.W / 2 + Math.sin(b.t * 0.7) * reach;
    const ty = e.L.hudTop + (e.L.skyBot - e.L.hudTop) * 0.42 + Math.sin(b.t * 1.3) * (e.L.skyBot - e.L.hudTop) * 0.18;
    b.dir = Math.cos(b.t * 0.7) >= 0 ? 1 : -1;
    b.x += (tx - b.x) * Math.min(1, dt * 3);
    b.y += (ty - b.y) * Math.min(1, dt * 3);
    b.bombT -= dt;
    if (b.bombT <= 0) {
      b.bombT = rand(1.8, 2.6);
      const k = e.S * 1.8, ax = e.W * rand(0.15, 0.85);
      e.bombs.push({ x: b.x + b.dir * 50 * k, y: b.y, vx: (ax - b.x) / 1.2, vy: -rand(140, 220) * e.S, t: 0, r: 0, fuse: 1.15 });
    }
    if (b.t > b.life) { b.leaving = true; showTaunt(); }
  }

  // ---------- update ----------
  function update(dt) {
    e.now += dt;
    if (e.mode === 'countdown') {
      e.cd -= dt;
      if (e.cd <= 0) { e.cd = 0; mode('play'); }
      return;
    }
    if (e.mode !== 'play' && e.mode !== 'title') return;
    const tsv = ts(), bv = boost();
    if (e.mode === 'title') {
      e.ambientT -= dt;
      if (e.ambientT <= 0 && e.geese.length < 3) {
        spawnGoose(pick(['hustler', 'hustler', 'speedster', 'enforcer']), -1, { ambient: true });
        e.ambientT = rand(1.5, 3);
      }
    }
    if (e.reloadT > 0) { e.reloadT -= dt; if (e.reloadT <= 0) { e.reloadT = 0; e.shells = W().max; sfx.reload(); } }
    // Tommy Gun: keep firing while the trigger is held; geese scatter if you hold it too long
    if (e.weapon === 'tommy' && e.trigger) {
      e.sprayT += dt; e.tommyT -= dt;
      if (e.tommyT <= 0) { e.tommyT += WEAPONS.tommy.rate; tommyShot(e.xh.x, e.xh.y, e.xh.y, false); }
      if (e.sprayT > 1) e.geese.forEach(g => {
        if (g.state === 'fly' && !g.ambient && Math.hypot(g.x - e.xh.x, g.y - e.xh.y) < 170 * e.S && Math.random() < dt * 4) {
          rot(g, (Math.random() < 0.5 ? 1 : -1) * rand(0.7, 1.3)); g.juke = 0.3; g.flipT = 0.6;
        }
      });
    } else e.sprayT = 0;
    updateKnives(dt);
    e.tauntCd = Math.max(0, e.tauntCd - dt);
    if (e.mode === 'play') {
      updateBats(dt);
      if (e.duckLevel && !e.taunt && e.tauntCd <= 0 && !e.transitioning && !(e.rs && e.rs.done)) showTaunt();
      if (e.bossT > 0) { e.bossT -= dt; if (e.bossT <= 0 && isBossRound() && !e.boss) spawnBoss(); }
      if (e.bruiserT > 0) { e.bruiserT -= dt; if (e.bruiserT <= 0 && !e.bruiser) spawnBruiser(); }
    }
    if (e.buff) { e.buff.t -= dt; if (e.buff.t <= 0) e.buff = null; }
    if (e.banner) { e.banner.t += dt; if (e.banner.t > (e.banner.life || 1.8)) e.banner = null; }
    if (e.taunt) { e.taunt.t += dt; if (e.taunt.t > e.taunt.dur) e.taunt = null; }
    for (let i = e.pend.length - 1; i >= 0; i--) { e.pend[i].at -= dt; if (e.pend[i].at <= 0) { const p = e.pend[i]; spawnGoose(p.type, p.idx, p.opts); e.pend.splice(i, 1); } }
    e.geese.forEach(g => moveGoose(g, dt * tsv, bv));
    e.geese = e.geese.filter(g => g.state !== 'gone');
    moveBruiser(dt * tsv);
    e.carriers.forEach(c => { c.t += dt; c.x += c.dx * dt * tsv; c.y += Math.sin(c.t * 3) * 20 * e.S * dt; });
    e.carriers = e.carriers.filter(c => c.x > -120 && c.x < e.W + 120);
    e.bombs.forEach(d => { d.t += dt; d.vy += 220 * e.S * dt * tsv; d.x += d.vx * dt * tsv; d.y += d.vy * dt * tsv; d.r += dt * 4; });
    for (let i = e.bombs.length - 1; i >= 0; i--) if (e.bombs[i].t > e.bombs[i].fuse) { smokePuff(e.bombs[i].x, e.bombs[i].y); sfx.boom(); e.bombs.splice(i, 1); }
    e.smokes.forEach(s => { s.t += dt; s.x += 10 * e.S * dt; });
    e.smokes = e.smokes.filter(s => s.t < s.life);
    if (e.boss) moveBoss(dt * tsv);
    e.parts.forEach(p => {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const light = p.k === 'feather' || p.k === 'confetti' || p.k === 'bill';
      if (p.k === 'paint') { p.vx *= 0.86; p.vy *= 0.86; } else p.vy += (light ? 120 : 500) * e.S * dt;
      p.vx *= 0.98;
      if (p.r != null) p.r += dt * 6;
      if (light) p.vy = Math.min(p.vy, (p.k === 'feather' ? 60 : 90) * e.S);
    });
    e.parts = e.parts.filter(p => p.t < p.life);
    e.pops.forEach(p => { p.t += dt; p.y -= 40 * e.S * dt; });
    e.pops = e.pops.filter(p => p.t < 1.1);
    e.bubbles.forEach(b => b.t += dt);
    e.bubbles = e.bubbles.filter(b => b.t < b.life);
    e.bursts.forEach(b => b.t += dt); e.bursts = e.bursts.filter(b => b.t < 0.4);
    e.trails.forEach(b => b.t += dt); e.trails = e.trails.filter(b => b.t < 0.3);
    e.rings.forEach(b => b.t += dt); e.rings = e.rings.filter(b => b.t < 0.6);
    e.flash = Math.max(0, e.flash - dt); e.shake = Math.max(0, e.shake - dt);
    if (e.themeName === 'rain') {
      while (e.rain.length < 90) e.rain.push({ x: rand(-40, e.W), y: rand(-e.H, e.H), v: rand(900, 1300) });
      e.rain.forEach(d => { d.y += d.v * e.S * dt; d.x += d.v * 0.18 * e.S * dt; if (d.y > e.H) { d.y = rand(-80, -10); d.x = rand(-60, e.W); } });
    } else if (e.rain.length) e.rain = [];
    updateCrosshair(e.xh, dt, mult(e.streak), !!(e.buff && e.buff.kind === 'fever'));
    if (e.mode !== 'play') return;
    if (!isBossRound() && e.autoNextT <= 0 && !e.transitioning) {
      if (!e.geese.length && !e.pend.length && e.roundEndT <= 0) {
        const resolved = e.track.filter(t => t !== 'r').length;
        if (e.groupWait > 0) { e.groupWait -= dt; if (e.groupWait <= 0) spawnGroup(); }
        else if (resolved >= 10 && !e.rs.done) {
          e.roundEndT = 1.2;
          if (e.rs.hits === 10) { e.rs.perfect = 1; addPts(1000, e.W / 2, e.H * 0.35, 'BLOCK DOMINATION +1,000', '#FFC83D'); }
        } else {
          if (e.groupEsc > 0) showTaunt();
          const gap = Math.max(0.5, 0.8 * Math.pow(0.94, e.round - 1));
          e.groupWait = e.groupEsc > 0 ? 2.4 : e.rushRound ? 0.6 : gap; e.groupEsc = 0;
        }
      }
    }
    if (e.summaryT > 0) {
      e.summaryT -= dt;
      if (e.summaryT <= 0) { e.summaryT = 0; mode('summary'); return; }
    }
    if (e.autoNextT > 0) {
      e.autoNextT -= dt;
      if (e.autoNextT <= 0) { e.autoNextT = 0; publicApi.nextRound(); }
    }
    if (e.roundEndT > 0) { e.roundEndT -= dt; if (e.roundEndT <= 0) endRound(); }
    pushHud();
  }

  function endRound() {
    if (e.mode !== 'play' || e.rs.done) return;
    e.rs.done = true; e.roundEndT = 0;
    const bossR = isBossRound();
    const passed = bossR ? e.rs.boss === 1 : e.rs.hits >= needed();
    const save = getSave();
    bankRound(save); storeSave(save);
    if (!passed) {
      gameOver(bossR
        ? `${bOf(e.round).name} was too strong · shades, chain, jacket`
        : `Round ${e.round} · only ${e.rs.hits} of 10 hit, needed ${needed()}`, 'round');
      return;
    }
    e.respect = Math.min(RESPECT_START, e.respect + cfg().respectClear);
    e.transitioning = true;
    const stageDone = stageOf(e.round).to === e.round;
    e.banner = {
      text: bossR ? 'BOSS DOWN' : stageDone ? 'STAGE CLEARED' : 'LEVEL ' + (e.round + 1),
      sub: 'LEVEL ' + (e.round + 1) + ' · MORE GEESE · MORE CHAOS',
      t: 0, life: 1.6, short: true,
    };
    // Short victory banner, then the Level Clear screen (stats + NEXT LEVEL button).
    // Frenzy practice keeps rolling straight into the next level.
    if (e.frenzy) e.autoNextT = 2.5; else e.summaryT = 1.6;
  }

  const bOf = r => BOSSES[Math.min(BOSSES.length - 1, (r / 5 - 1) | 0)];

  function gameOver(why, kind = 'respect') {
    if (e.frenzy) {
      // Practice never ends: run the level back.
      if (e.rs) e.rs.done = true;
      e.respect = RESPECT_START; e.boss = null; e.bombs = [];
      e.geese = []; e.pend = []; e.bubbles = []; e.bruiser = null; e.taunt = null; e.bats = [];
      e.round = Math.max(0, e.round - 1);
      e.transitioning = true;
      e.banner = { text: 'RUN IT BACK', sub: 'FRENZY · PRACTICE MODE', t: 0, short: true };
      e.autoNextT = 1.2;
      return;
    }
    const save = getSave();
    if (e.rs && !e.rs.counted) bankRound(save);
    if (e.score > save.high) save.high = e.score;
    storeSave(save);
    e.overKind = kind;
    e.overWhy = why;
    mode('over');
  }

  function mode(m) {
    e.mode = m;
    if (m === 'pause') stopMusic();
    else if (m === 'play' || m === 'countdown') { if (getSave().music) startMusic(); }
    onScreen(m, publicApi);
    pushHud(true);
  }

  // ---------- draw ----------
  function sf2(path, fill, lw = 3) { ctx.fillStyle = fill; ctx.fill(path); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(path); }
  function ell2(x, y, rx, ry, fill, lw = 3) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7);
    ctx.fillStyle = fill; ctx.fill();
    if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
  }

  // Speech bubble. cy is the bubble's bottom edge; long lines wrap to two lines and shrink to fit.
  function comic(text, cx, cy, ax, ay, scale = 1) {
    ctx.save();
    let size = 20 * e.S * scale;
    ctx.font = `${Math.round(size)}px Bangers, Bungee, Impact, sans-serif`;
    const maxW = e.W - 16;
    let lines = [text];
    if (ctx.measureText(text).width + 24 * e.S * scale > maxW) {
      const words = text.split(' ');
      let best = null;
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
        const wMax = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
        if (!best || wMax < best.w) best = { w: wMax, lines: [a, b] };
      }
      if (best) lines = best.lines;
    }
    let tw = Math.max(...lines.map(l => ctx.measureText(l).width));
    if (tw + 24 * e.S * scale > maxW) { size *= (maxW - 24 * e.S * scale) / tw; ctx.font = `${Math.round(size)}px Bangers, Bungee, Impact, sans-serif`; tw = Math.max(...lines.map(l => ctx.measureText(l).width)); }
    const lh = size * 1.12;
    const w = tw + 24 * e.S * scale, h = lh * lines.length + 12 * e.S * scale;
    cx = Math.max(w / 2 + 6, Math.min(e.W - w / 2 - 6, cx));
    cy = Math.max(e.L.hudTop + h + 6, Math.min(e.H - e.L.tray - 4, cy));
    const below = ay < cy - h; // speaker is above the bubble: tail goes up
    const edge = below ? cy - h + 2 : cy - 2;
    ctx.fillStyle = '#FFE14D'; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    const tx = Math.max(cx - w / 2 + 14 * e.S, Math.min(cx + w / 2 - 14 * e.S, ax));
    ctx.beginPath(); ctx.moveTo(tx - 9 * e.S, edge); ctx.lineTo(ax, ay); ctx.lineTo(tx + 6 * e.S, edge); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h, w, h, 10 * e.S); ctx.fill(); ctx.stroke();
    ctx.fillRect(tx - 7 * e.S, below ? edge : edge - 3, 12 * e.S, 5);
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((l, i) => ctx.fillText(l, cx, cy - h + 6 * e.S * scale + lh * (i + 0.5) + 1));
    ctx.restore();
  }

  function txt(s, x, y, size, color, rt = 0, a = 1) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rt); ctx.globalAlpha = a;
    ctx.font = `${Math.round(size * e.S)}px Bungee, Impact, sans-serif`;
    const maxW = e.W * 0.92, w = ctx.measureText(s).width;
    if (w > maxW) ctx.scale(maxW / w, maxW / w); // long lines shrink to fit narrow phones
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
    ctx.strokeText(s, 0, 0); ctx.fillStyle = color; ctx.fillText(s, 0, 0);
    ctx.restore();
  }

  // ---------- Shoutout Goose: a player's name flies across the sky (can't be shot) ----------
  const SHOUT_CREW = { color: '#FFC83D', items: ['bigchain', 'grill'] };
  function updateShout(dt) {
    if (e.mode === 'pause' || e.mode === 'over') return;
    if (!e.shout && e.shoutQ.length) {
      const name = e.shoutQ.shift();
      const dir = Math.random() < 0.5 ? 1 : -1;
      e.shout = { name, dir, x: dir > 0 ? -60 * e.S : e.W + 60 * e.S, y: e.H * 0.16, t: 0, ph: 0 };
      sfx.honk(0, true);
    }
    const sh = e.shout;
    if (!sh) return;
    sh.t += dt; sh.ph += dt * 12;
    sh.x += sh.dir * (e.W + 520 * e.S) / 6 * dt; // about 6 seconds across
    if ((sh.dir > 0 && sh.x > e.W + 480 * e.S) || (sh.dir < 0 && sh.x < -480 * e.S)) e.shout = null;
  }
  function drawShout() {
    const sh = e.shout;
    if (!sh) return;
    const y = sh.y + Math.sin(sh.t * 3) * 6 * e.S;
    const label = 'SHOUTOUT: ' + sh.name.toUpperCase();
    ctx.save();
    ctx.font = `${Math.round(15 * e.S)}px Bungee, Impact, sans-serif`;
    const w = ctx.measureText(label).width + 24 * e.S, h = 28 * e.S;
    const bx = sh.dir > 0 ? sh.x - 70 * e.S - w : sh.x + 70 * e.S;
    // tow rope from beak... well, from the feet
    ctx.strokeStyle = '#F4F1E8'; ctx.lineWidth = 2 * e.S;
    ctx.beginPath(); ctx.moveTo(sh.x - sh.dir * 20 * e.S, y + 10 * e.S); ctx.lineTo(sh.dir > 0 ? bx + w : bx, y + 4 * e.S); ctx.stroke();
    const wave = Math.sin(sh.t * 8) * 2 * e.S;
    ctx.fillStyle = '#FF4FA3'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(bx, y - h / 2 + wave, w, h, 8 * e.S); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFF3C4'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + w / 2, y + wave + 1);
    ctx.restore();
    drawBird(ctx, 'hustler', sh.x, y, e.S * 0.8, sh.dir, sh.ph, { crew: SHOUT_CREW });
  }

  function draw() {
    ctx.setTransform(e.DPR, 0, 0, e.DPR, 0, 0);
    ctx.save();
    if (e.shake > 0) ctx.translate(rand(-4, 4) * e.S * e.shake * 8, rand(-4, 4) * e.S * e.shake * 8);
    ctx.drawImage(bgC, 0, 0, e.W, e.H);
    e.carriers.forEach(c => drawLoaf(ctx, c.x, c.y, c.t, true, e.S, false));
    e.geese.forEach(g => {
      if (g.juke > 0 && g.state === 'fly') {
        ctx.strokeStyle = 'rgba(244,241,232,.7)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = -1; i <= 1; i++) {
          ctx.moveTo(g.x - g.vx * 40 * e.S + i * 8 * e.S * g.vy, g.y - g.vy * 40 * e.S - i * 8 * e.S * g.vx);
          ctx.lineTo(g.x - g.vx * 70 * e.S + i * 8 * e.S * g.vy, g.y - g.vy * 70 * e.S - i * 8 * e.S * g.vx);
        }
        ctx.stroke();
      }
      if (g.type === 'enforcer' && g.dash > 0) {
        ctx.strokeStyle = 'rgba(255,111,181,.6)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(g.x - g.vx * 30 * e.S, g.y - g.vy * 30 * e.S); ctx.lineTo(g.x - g.vx * 90 * e.S, g.y - g.vy * 90 * e.S); ctx.stroke();
      }
      const roll = g.roll > 0 ? Math.cos((0.5 - g.roll) / 0.5 * Math.PI * 2) : null;
      const look = g.type === 'boss' ? { body: '#F4F1E8', wing: '#DCD6C6', neck: '#F4F1E8', head: '#F4F1E8' } : TYPES[g.type];
      drawBird(ctx, g.type, g.x, g.y, e.S * 0.85, g.dir, g.ph, {
        hp: g.hp, rot: g.rot, dead: g.state === 'fall', still: g.stun > 0 || g.stagger > 0,
        roll, alpha: g.iframe ? 0.5 : null, dash: g.dash > 0, stagger: g.stagger > 0, now: e.now,
        bossCfg: g.type === 'boss' ? e.boss.cfg : look, stage: g.type === 'boss' ? e.boss.stage : 0,
        crew: g.type === 'boss' ? null : e.crew,
      });
      if (g.flipT != null && g.state !== 'fall') drawFlip(ctx, g.x, g.y, e.S * 0.9, g.dir, 0.9 - g.flipT);
    });
    if (e.boss) {
      const k = e.S * 1.8;
      if (!e.boss.dead && !e.boss.leaving) {
        const st = STAGES[e.boss.stage];
        const wx = e.boss.x + e.boss.dir * st[2] * k, wy = e.boss.y + st[3] * k;
        ctx.strokeStyle = 'rgba(255,111,181,' + (0.55 + Math.sin(e.now * 8) * 0.35) + ')';
        ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(wx, wy, st[4] * k * 1.25, 0, 7); ctx.stroke();
      }
      ctx.save();
      if (e.boss.hitT > 0) ctx.globalAlpha = 0.6;
      drawBird(ctx, 'boss', e.boss.x, e.boss.y, k, e.boss.dir, e.boss.ph, {
        dead: e.boss.dead, rot: e.boss.dead ? e.now * 3 : 0,
        bossCfg: e.boss.cfg, stage: e.boss.stage, now: e.now,
      });
      ctx.restore();
      if (!e.boss.dead && !e.boss.leaving) txt('HIT THE ' + STAGES[e.boss.stage][1], e.boss.x, e.boss.y + 52 * k, 14, '#FF6FB5', 0, 0.9);
    }
    if (e.bruiser) {
      const b = e.bruiser, k = e.S * 1.55;
      ctx.save();
      if (b.flash > 0) ctx.globalAlpha = 0.55;
      drawBird(ctx, 'armored', b.x, b.y, k, b.dir, b.ph, { hp: 2 });
      ctx.restore();
      ctx.strokeStyle = `rgba(255,200,61,${0.5 + Math.sin(e.now * 7) * 0.3})`;
      ctx.lineWidth = 4; ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.arc(b.x, b.y, 66 * e.S, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      txt('BOUNTY x' + b.hp, b.x, b.y - 58 * e.S, 14, '#FFC83D', 0, 0.9);
    }
    e.bombs.forEach(d => {
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.r);
      drawLoaf(ctx, 0, 0, d.t, false, e.S * 0.8, true);
      ctx.restore();
    });
    e.parts.forEach(p => {
      const a = 1 - p.t / p.life; ctx.globalAlpha = a;
      if (p.k === 'feather') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = '#F4F1E8'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(0, 0, 9 * e.S, 3.5 * e.S, 0, 0, 7); ctx.fill(); ctx.stroke();
        ctx.restore();
      } else if (p.k === 'hat') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(e.S * 0.9, e.S * 0.9); ctx.translate(-108, -6);
        ctx.fillStyle = '#6B7A3A'; ctx.fill(new Path2D('M94 12 L98 0 L118 0 L122 12 Z'));
        ctx.restore();
      } else if (p.k === 'confetti' || p.k === 'bill') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(1, Math.cos(p.r * 1.7));
        const w = (p.k === 'bill' ? 16 : 7) * e.S * p.sz, h = (p.k === 'bill' ? 8 : 4) * e.S * p.sz;
        ctx.fillStyle = p.c; ctx.fillRect(-w / 2, -h / 2, w, h);
        if (p.k === 'bill') { ctx.strokeStyle = '#1F5E24'; ctx.lineWidth = 1; ctx.strokeRect(-w / 2, -h / 2, w, h); ctx.beginPath(); ctx.arc(0, 0, h * 0.3, 0, 7); ctx.stroke(); }
        ctx.restore();
      } else if (p.k === 'paint') {
        const g2 = Math.min(1, p.t * 6);
        ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, 9 * e.S * p.sz * g2, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(p.x + 8 * e.S * p.sz, p.y + 5 * e.S, 3.5 * e.S * g2, 0, 7); ctx.arc(p.x - 6 * e.S, p.y + 9 * e.S * p.sz, 3 * e.S * g2, 0, 7); ctx.fill();
      } else {
        ctx.fillStyle = p.k === 'gold' ? '#FFC83D' : p.k === 'silver' ? '#D9DEE8' : p.k === 'shard' ? '#111' : '#FFF3C4';
        ctx.beginPath(); ctx.arc(p.x, p.y, (p.k === 'gold' ? 5 : 3) * e.S, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
    e.smokes.forEach(s => {
      const a = Math.min(1, s.t * 4, (s.life - s.t) * 1.5) * 0.88;
      ctx.fillStyle = `rgba(214,206,226,${a})`;
      for (let i = 0; i < 7; i++) {
        const an = s.seed + i * 0.9;
        ctx.beginPath();
        ctx.arc(s.x + Math.cos(an) * s.r * 0.55, s.y + Math.sin(an) * s.r * 0.35, s.r * (0.45 + (i % 3) * 0.1) * Math.min(1, s.t * 3), 0, 7);
        ctx.fill();
      }
    });
    ctx.drawImage(fgC, 0, 0, e.W, e.H);
    if (e.rain.length) {
      ctx.strokeStyle = 'rgba(190,210,255,.45)'; ctx.lineWidth = 1.5 * e.S; ctx.lineCap = 'round';
      ctx.beginPath();
      e.rain.forEach(d => { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 4 * e.S, d.y - 22 * e.S); });
      ctx.stroke();
    }
    e.rings.forEach(r => {
      const p = r.t / 0.6; ctx.globalAlpha = 1 - p; ctx.lineWidth = 6 * e.S;
      [0, 0.25].forEach((o, i) => {
        ctx.strokeStyle = i ? '#F4F1E8' : '#FFC83D';
        ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(1, (p - o) * 120 * e.S), 0, 7); ctx.stroke();
      });
      ctx.globalAlpha = 1;
      if (p < 0.5) drawDrone(ctx, r.x, r.y, r.t * 3, e.S);
    });
    e.bubbles.forEach(b => {
      let ax, ay;
      if (b.g) { if (b.g.state === 'gone') return; ax = b.g.x; ay = b.g.y - 22 * e.S; }
      else { const p = b.anchor(); if (!p) return; ax = p[0]; ay = p[1]; }
      const pop = Math.min(1, b.t * 8);
      comic(b.text, ax + 30 * e.S, ay - 26 * e.S, ax, ay, 0.6 + 0.4 * pop);
    });
    if (e.taunt) {
      const pos = drawTauntGoose(ctx, e.taunt, e.W, e.H, e.S, e.L, e.now);
      const tz = e.taunt;
      // smaller hit circle on the Duck Hunt level
      tz.head = { x: pos.hx, y: pos.hy, r: pos.hr * (e.duckLevel ? 0.5 : 0.7), out: pos.p > 0.85 && pos.dodge < 0.5 };
      if (tz.bounty && !tz.hit) {
        // pulsing red target on his head + price tag, so players know he's worth shooting
        const pulse = 0.5 + 0.5 * Math.sin(e.now * 12);
        ctx.save();
        ctx.fillStyle = `rgba(255,40,40,${0.10 + pulse * 0.12})`;
        ctx.beginPath(); ctx.arc(pos.hx, pos.hy, pos.hr * 1.05, 0, 7); ctx.fill();
        ctx.strokeStyle = `rgba(255,59,59,${0.7 + pulse * 0.3})`; ctx.lineWidth = 5 * e.S;
        ctx.setLineDash([8 * e.S, 6 * e.S]); ctx.lineDashOffset = -e.now * 40;
        ctx.beginPath(); ctx.arc(pos.hx, pos.hy, pos.hr * (1.05 + pulse * 0.15), 0, 7); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { ctx.moveTo(pos.hx + dx * pos.hr * 0.6, pos.hy + dy * pos.hr * 0.6); ctx.lineTo(pos.hx + dx * pos.hr * 1.4, pos.hy + dy * pos.hr * 1.4); });
        ctx.stroke();
        ctx.restore();
        if (pos.p > 0.6) txt('HIT HIM! +' + Math.round(hecklerPts() * mult(e.streak + 1)).toLocaleString(), pos.tagX, pos.tagY, 17 + pulse * 2, '#FF5A5A', -0.06, 1);
      }
      if (pos.p > 0.6) comic(e.taunt.line, pos.x, pos.y, pos.ax, pos.ay, 1.15);
    }
    e.knives.forEach(kn => drawKnife(ctx, kn.x, kn.y, kn.spin, e.S * 1.2));
    e.trails.forEach(t => {
      const a = 1 - t.t / 0.3;
      const tc = shellSkin() ? shellSkin().trail : ['rgba(255,140,40,', 'rgba(255,224,138,'];
      ctx.strokeStyle = `${tc[0]}${a})`; ctx.lineWidth = 10 * e.S * a; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(e.W / 2, e.H); ctx.lineTo(t.x, t.y); ctx.stroke();
      ctx.strokeStyle = `${tc[1]}${a})`; ctx.lineWidth = 4 * e.S * a; ctx.stroke();
    });
    e.bursts.forEach(b => {
      const p = b.t / 0.4;
      drawReticle(ctx, b.x, b.y, b.style, e.S * (1 + p * 0.5), 1 - p);
      ctx.globalAlpha = 1 - p; ctx.fillStyle = shellSkin() ? shellSkin().burst : '#FFF3C4';
      ctx.beginPath();
      const r = 30 * e.S * (0.5 + p);
      for (let i = 0; i < 8; i++) {
        const an = i / 8 * Math.PI * 2;
        ctx.lineTo(b.x + Math.cos(an) * r, b.y + Math.sin(an) * r);
        ctx.lineTo(b.x + Math.cos(an + 0.39) * r * 0.3, b.y + Math.sin(an + 0.39) * r * 0.3);
      }
      ctx.fill(); ctx.globalAlpha = 1;
    });
    e.pops.forEach(p => txt(p.text, p.x, p.y, p.size, p.color, -0.08, Math.min(1, (1.1 - p.t) * 3)));
    drawShout();
    if (e.banner) {
      const life = e.banner.life || 1.8;
      const a = Math.min(1, e.banner.t * 4, (life - e.banner.t) * 3);
      txt(e.banner.text, e.W / 2, e.H * 0.36, e.banner.short ? 36 : 44, '#FFC83D', -0.06, a);
      txt(e.banner.sub, e.W / 2, e.H * 0.36 + 42 * e.S, 18, '#F4F1E8', -0.06, a);
      if (e.banner.crew) {
        const pop = 1 + Math.max(0, 0.25 - Math.abs(e.banner.t - 0.5)) * 1.2; // little punch-in
        txt(e.banner.crew.name, e.W / 2, e.H * 0.36 + 78 * e.S, 20 * pop, e.banner.crew.color, -0.06, a);
        txt('JUST ROLLED UP', e.W / 2, e.H * 0.36 + 104 * e.S, 13, '#F4F1E8', -0.06, a);
      }
    }
    if (e.bats.length) drawBats();
    if ((e.mode === 'play' || e.mode === 'countdown') && e.xh.visible) drawCrosshair(ctx, e.xh, e.now);
    if (e.mode === 'countdown') {
      const n = Math.ceil(e.cd / 0.4);
      txt(String(Math.max(1, n)), e.W / 2, e.H * 0.4, 90, '#FFC83D', -0.05, 0.95);
      txt('GET READY', e.W / 2, e.H * 0.4 + 90 * e.S, 22, '#F4F1E8', -0.05, 0.9);
    }
    ctx.restore();
    if (e.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${e.flash * 3})`; ctx.fillRect(0, 0, e.W, e.H); }
  }

  // ---------- HUD ----------
  function pushHud(force) {
    const snap = {
      mode: e.mode, score: Math.max(0, e.score), mult: mult(e.streak), round: e.round,
      respect: Math.round(e.respect), shells: e.shells,
      reloading: e.reloadT > 0 ? 1 - e.reloadT / (e.reloadMax || 0.8) : 0,
      weapon: e.weapon, ammoMax: W().max, weapons: unlockedWeapons(getSave().best),
      suggest: e.levelKind && BEST_FOR[e.levelKind] !== e.weapon && unlockedWeapons(getSave().best).includes(BEST_FOR[e.levelKind]) ? BEST_FOR[e.levelKind] : null,
      fever: !!(e.buff && e.buff.kind === 'fever'),
      buff: e.buff ? { kind: e.buff.kind, t: Math.ceil(e.buff.t) } : null,
      track: e.track, needed: needed(),
      boss: e.boss && !e.boss.dead ? { name: e.boss.cfg.short, pct: Math.max(0, Math.round((1 - e.boss.done / e.boss.total) * 100)) } : null,
      stage: e.stageName,
      why: e.overWhy || null,
      frenzy: e.frenzy,
      shellSkin: loadout().shell || null,
    };
    const key = JSON.stringify(snap);
    if (force || key !== e.hudKey) { e.hudKey = key; onHud(snap); }
  }

  // ---------- public API ----------
  const publicApi = {
    startGame(opts = {}) {
      if (!unlockedWeapons(getSave().best).includes(e.weapon)) e.weapon = 'shotgun';
      e.frenzy = !!opts.frenzy && loadout().frenzy;
      e.revived = false; e.overKind = null; e.overWhy = null; e.runId = (e.runId || 0) + 1;
      e.score = 0; e.round = 0; e.streak = 0; e.bestMult = 1; e.respect = RESPECT_START; e.whiffs = 0; e.stageName = ''; e.transitioning = false;
      const prev = e.xh;
      e.xh = createCrosshair(xhStyle());
      if (prev && prev.visible) { e.xh.x = prev.x; e.xh.y = prev.y; } else centerCrosshair();
      e.xh.visible = true;
      this.nextRound();
    },
    nextRound() {
      e.round++;
      e.autoNextT = 0; e.summaryT = 0; e.transitioning = false;
      if (wantTheme() !== e.themeName) rebuildLayers();
      e.rs = { kills: { hustler: 0, speedster: 0, armored: 0, enforcer: 0 }, armor: 0, juke: 0, multi: 0, perfect: 0, boss: 0, bruiser: 0, squads: 0, pts: 0, hits: 0, done: false, startLife: getSave().life };
      e.squads = {};
      e.geese = []; e.pend = []; e.carriers = []; e.bombs = []; e.smokes = []; e.bubbles = []; e.bruiser = null; e.bats = []; e.batT = 1.5;
      e.taunt = null; e.boss = null; e.buff = null; e.transitioning = false;
      refillAll(); e.missRun = 0; e.roundEndT = 0; e.bestMult = mult(e.streak);
      if (!e.frenzy) { const sv = getSave(); if (e.round > (sv.best || 0)) { sv.best = e.round; storeSave(sv); } }
      e.levelKind = levelKind(e.round);
      e.duckLevel = !e.levelKind && !isBossRound() && e.round === cfg().duckLevel;
      e.tauntCd = e.duckLevel ? 2.5 : e.tauntCd;
      // first swarm / conga level hands you the weapon built for it
      const intro = (e.round === WEAPONS.tommy.unlock && e.levelKind === 'swarm') || (e.round === WEAPONS.knife.unlock && e.levelKind === 'conga');
      if (intro) setWeapon(BEST_FOR[e.levelKind]);
      e.track = new Array(10).fill('r');
      const bb = bOf(e.round);
      if (isBossRound()) {
        e.queue = []; e.groupWait = 99; e.rushRound = false; e.bossT = 1.3; e.bruiserT = 0;
      } else {
        e.queue = [];
        for (let i = 0; i < 10; i++) {
          const t = pickType(e.round);
          // conga lines fly in formation, so no rolling speedsters or dashing enforcers in them
          e.queue.push(e.levelKind === 'conga' && (t === 'speedster' || t === 'enforcer') ? 'hustler' : t);
        }
        const st = stageOf(e.round);
        const stageStart = e.round === st.from;
        e.rushRound = !e.levelKind && !isBossRound() && e.round % 3 !== 0 && e.round >= st.from + 2 && Math.random() < 0.25;
        // spawn pressure: intervals shrink 15% per level, floor 0.25s
        e.groupWait = e.rushRound ? 0.6 : Math.max(0.5, 1.4 * Math.pow(0.94, e.round - 1));
        e.bossT = 0;
        e.bruiserT = e.round % 3 === 0 && !e.levelKind ? 1.6 : 0; // swarm/conga levels skip the Bruiser
      }
      e.stageName = stageOf(e.round).name;
      e.crew = crewOf(e.round);
      e.banner = {
        text: isBossRound() ? 'BOSS WAVE' : e.duckLevel ? 'DUCK HUNT!' : e.levelKind === 'bats' ? 'BAT CAVE!' : e.levelKind === 'swarm' ? (e.round === WEAPONS.tommy.unlock ? 'TOMMY TIME!' : 'SWARM!') : e.levelKind === 'conga' ? 'CONGA LINE!' : e.rushRound ? 'FLOCK RUSH!' : e.round % 3 === 0 ? 'BOUNTY ROUND' : 'LEVEL ' + e.round,
        sub: isBossRound() ? bb.name
          : e.levelKind === 'swarm' ? (e.round === WEAPONS.tommy.unlock ? 'TOMMY GUN UNLOCKED · HOLD TO SPRAY' : 'BEST PICK: TOMMY GUN · HOLD TO SPRAY')
          : e.levelKind === 'conga' ? (e.round === WEAPONS.knife.unlock ? 'BUTTER KNIFE UNLOCKED · ONE THROW, WHOLE LINE' : 'BEST PICK: BUTTER KNIFE · LINE THEM UP')
          : e.levelKind === 'bats' ? 'BATS ON THE LENS · AIM AROUND THEM · 1.5X POINTS'
          : e.duckLevel ? 'THE HECKLER IS OUT · HIT HIM BEFORE HE DUCKS · +' + fmt(cfg().points.heckler * 2)
          : e.rushRound ? 'THEY SMELL CRUMBS — MOVE FAST'
          : e.round % 3 === 0 ? 'BRUISER INBOUND · +' + fmt(cfg().points.bruiser)
          : e.round === stageOf(e.round).from ? stageOf(e.round).name + ' · ' + stageOf(e.round).tag
          : 'HIT ' + needed() + ' OF 10',
        t: 0,
        crew: e.crew, life: e.crew ? 2.6 : 1.8,
      };
      mode('play');
    },
    pause() { if (e.mode === 'play') { mode('pause'); } },
    resume() {
      if (e.mode !== 'pause') return;
      e.last = performance.now();
      e.cd = 1.2;
      mode('countdown');
    },
    goTitle() {
      if (e.rs && !e.rs.counted && (e.mode === 'pause' || e.mode === 'play' || e.mode === 'countdown')) {
        const save = getSave(); bankRound(save);
        if (e.score > save.high && !e.frenzy) save.high = e.score;
        storeSave(save);
      }
      e.bossT = 0; e.bruiserT = 0; e.taunt = null;
      e.geese = []; e.pend = []; e.carriers = []; e.bombs = []; e.smokes = []; e.bubbles = []; e.bruiser = null; e.bats = []; e.batT = 1.5;
      e.boss = null; e.taunt = null; e.banner = null; e.buff = null; e.overWhy = null; e.autoNextT = 0; e.summaryT = 0; e.transitioning = false;
      mode('title');
    },
    fire,
    setWeapon,
    cycleWeapon() {
      const list = unlockedWeapons(getSave().best);
      if (list.length < 2) return false;
      return setWeapon(list[(list.indexOf(e.weapon) + 1) % list.length]);
    },
    // Shoutout Goose (queued; one in the sky at a time, at most 6 waiting)
    shoutout(name) { if (name && e.shoutQ.length < 6) e.shoutQ.push(String(name).slice(0, 24)); },
    // Second Chance: once per run, after Respect hits zero or a failed level.
    canRevive() { return e.mode === 'over' && !e.revived && !e.frenzy && e.round >= 1; },
    revive() {
      if (!publicApi.canRevive()) return false;
      e.revived = true; e.overWhy = null;
      const keepStreak = e.streak;
      e.respect = Math.min(RESPECT_START, Math.max(0, e.respect) + RESPECT_START * 0.25);
      if (e.overKind === 'round') {
        e.round = Math.max(0, e.round - 1);
        publicApi.nextRound();          // retry the same level
        e.streak = keepStreak; e.bestMult = mult(e.streak);
        e.banner = { text: 'SECOND CHANCE', sub: 'LEVEL ' + e.round + ' · RUN IT BACK', t: 0, short: true };
      } else {
        if (e.rs) e.rs.counted = false; // points from here on still count once
        e.shells = W().max; e.reloadT = 0; e.missRun = 0; e.taunt = null; e.trigger = false;
        e.banner = { text: 'SECOND CHANCE', sub: 'FULL RELOAD · +25 RESPECT', t: 0, short: true };
      }
      e.last = performance.now();
      e.cd = 1.2;
      mode('countdown');
      return true;
    },
    countdown() { return e.mode === 'countdown' ? Math.ceil(e.cd * 1.2 / 1.2 + 0.001) : 0; },
    summary() {
      const bossR = isBossRound();
      const save = getSave();
      const ri = rankIdx(save.life);
      const rows = [];
      let base = 0;
      ['hustler', 'speedster', 'armored', 'enforcer'].forEach(t => {
        const c = e.rs.kills[t];
        const p = c * TYPES[t].pts + (t === 'armored' ? e.rs.armor * 100 : 0);
        base += p;
        if (c || (t === 'armored' && e.rs.armor) || (!bossR && t === 'hustler')) rows.push([TYPES[t].name, c, p]);
      });
      [['Juke Intercept', e.rs.juke, 150], ['Double / Triple Tap-Out', e.rs.multi, 200], ['Squad wipe', e.rs.squads, 2500], ['Bruiser bounty', e.rs.bruiser, cfg().points.bruiser], ['Block Domination', e.rs.perfect, 1000], ['Boss takedown', e.rs.boss, TYPES.boss.pts], ['Heckler busted', e.rs.ducks || 0, hecklerPts()]]
        .forEach(([n, c, v]) => { if (c) { rows.push([n, c, c * v]); base += c * v; } });
      const heat = Math.max(0, e.rs.pts - base);
      if (heat > 0) rows.push(['Street Heat & fever bonus', e.bestMult.toFixed(1) + 'x', heat]);
      return {
        round: e.round, bossRound: bossR, boss: bOf(e.round), passed: bossR ? e.rs.boss === 1 : e.rs.hits >= needed(),
        stage: e.stageName,
        stageNext: e.round < STAGE_LIST[STAGE_LIST.length - 1].to ? STAGE_LIST.find(s => s.from > e.round) : null,
        stageDone: stageOf(e.round).to === e.round,
        stageSpd: stageOf(e.round).spd,
        head: bossR ? 'BOSS DOWN' : e.rs.perfect ? 'BLOCK DOMINATION' : 'BLOCK CLEARED',
        hits: e.rs.hits, needed: needed(), track: e.track, rows, total: Math.max(0, e.rs.pts),
        respect: Math.round(e.respect),
        rankIdx: ri, nextRank: ri < 4 ? { name: rankName(ri + 1), min: rankMin(ri + 1) } : null,
        life: save.life, rankUp: ri > rankIdx(e.rs.startLife),
        perk: rankName(ri), perkText: rankPerk(ri),
        bossNext: (e.round + 1) % 5 === 0 ? bOf(e.round + 1) : null,
      };
    },
    overInfo() {
      const save = getSave();
      const ri = rankIdx(save.life);
      return {
        why: e.overWhy || '', score: Math.max(0, e.score), round: Math.max(1, e.round), high: save.high,
        newHigh: e.score >= save.high && e.score > 0, life: save.life, rankIdx: ri,
        quip: pick(BARKS.taunt).toUpperCase(),
        canRevive: publicApi.canRevive(), revived: e.revived, frenzy: e.frenzy, runId: e.runId || 0,
      };
    },
  };

  const rankName = i => ['Porch Duckling', 'Alley Runner', 'Park Enforcer', 'Pond Kingpin', 'Certified Gangta Goose'][i];
  const rankMin = i => [0, 2500, 10000, 25000, 50000][i];
  const rankPerk = i => ['Default reticle', 'Neon crosshair + snapback reticle', 'Chunky gold chain reticle + 808 bass boom', 'Golden shell reticle + low-rider pond scenery', 'Diamond grillz emblem + boombox blast'][i];

  // ---------- loop & input ----------
  // Schedule the next frame first, and isolate update/draw, so one bad frame can never freeze
  // the game (which used to leave no crosshair and no firing until a reload).
  let frameErrors = 0;
  function frame(t) {
    e.raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (t - e.last) / 1000));
    e.last = t;
    try { update(dt); } catch (err) { if (frameErrors++ < 5) console.error('[gangta] update failed', err); }
    try { updateShout(dt); } catch { /* cosmetic */ }
    try { draw(); } catch (err) { if (frameErrors++ < 5) console.error('[gangta] draw failed', err); }
  }

  // ---------- input ----------
  // Taps anywhere on the play field fire, even if a non-interactive layer (speech bubble, HUD
  // panel, banner) sits on top of the canvas. Buttons, links, forms and menus keep their taps.
  const INTERACTIVE = 'button, a, input, textarea, select, label, [role="button"], [role="tab"], .scr, .admin';
  const inPlay = () => e.mode === 'play' || e.mode === 'countdown';
  let lastFire = { id: -1, t: 0 };
  function onPointerDown(ev) {
    if (!inPlay()) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    const tgt = ev.target;
    if (tgt !== canvas && tgt && tgt.closest && tgt.closest(INTERACTIVE)) return;
    // the same physical tap can reach both listeners; fire once
    if (ev.pointerId === lastFire.id && ev.timeStamp - lastFire.t < 30) return;
    lastFire = { id: ev.pointerId, t: ev.timeStamp };
    if (ev.cancelable) ev.preventDefault();
    try { fire(ev.clientX, ev.clientY, ev.pointerType !== 'mouse'); }
    catch (err) { console.error('[gangta] fire failed', err); }
  }
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerdown', ev => { if (ev.target !== canvas) onPointerDown(ev); }, { capture: true });
  canvas.addEventListener('pointermove', ev => {
    e.aim = { x: ev.clientX, y: ev.clientY };
    const lift = ev.pointerType !== 'mouse' ? e.xh.fingerOffsetY : 0;
    e.xh.x = ev.clientX; e.xh.y = ev.clientY + lift; e.xh.visible = true; e.xh.style = xhStyle();
  });
  canvas.addEventListener('pointerleave', () => { e.aim = null; });
  const release = () => { e.trigger = false; };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('blur', release);
  window.addEventListener('keyup', ev => { if (ev.key === ' ') release(); });
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (document.hidden && (e.mode === 'play' || e.mode === 'countdown')) mode('pause'); });
  window.addEventListener('keydown', ev => {
    if ((ev.key === 'Escape' || ev.key === 'p') && e.mode === 'play') mode('pause');
    else if (ev.key === 'Escape' && e.mode === 'pause') publicApi.resume();
    else if (ev.key === ' ' && e.mode === 'play' && e.aim) { ev.preventDefault(); if (!ev.repeat) fire(e.aim.x, e.aim.y, false); }
    else if (['1', '2', '3'].includes(ev.key)) setWeapon(WEAPON_ORDER[+ev.key - 1]);
    else if (ev.key === 'q' || ev.key === 'Q') publicApi.cycleWeapon();
  });

  resize();
  e.raf = requestAnimationFrame(frame);
  publicApi.stop = () => cancelAnimationFrame(e.raf);
  return publicApi;
}
