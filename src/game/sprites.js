import { drawDrip } from './crews.js';

const INK = '#1A1633';

const P = s => new Path2D(s);

export const G = {
  tail: P('M20 40 L4 34 L8 48 Z'), neck: P('M80 40 Q94 30 104 22'), beak: P('M116 16 L134 21 L116 26Z'),
  wingB: P('M40 34 C34 4 16 -10 2 -8 C18 8 26 26 34 40Z'), wingF: P('M46 40 C44 6 70 -14 88 -12 C76 8 66 28 60 44Z'),
  cap: P('M97 13 C99 1 117 1 118 11Z'), brimBack: P('M100 9 L86 8 L89 13 Z'), visor: P('M100 9 L127 7 L129 12 L100 13 Z'),
  bucket: P('M94 12 L98 0 L118 0 L122 12 Z'), crown: P('M96 8 L98 -6 L104 2 L109 -9 L114 2 L120 -6 L121 8 Z'),
  copcap: P('M95 10 L97 0 L120 -2 L122 8 Z'), copbrim: P('M110 9 L130 9 L128 13 L110 13 Z'),
  feet: P('M34 56 l-12 8 M44 57 l-10 9'), chin: P('M102 24 Q108 29 114 24'), chain: P('M84 34 Q92 40 100 30'),
  bossNeck: P('M80 40 Q86 10 104 22'),
};

// large heckler goose (rises from reeds for taunts)
export const T = {
  body: P('M30 262 C30 192 70 162 110 162 C150 162 190 192 190 262Z'), hood: P('M62 196 C70 166 150 166 158 196'),
  neck: P('M110 176 C106 150 104 124 106 100'), chain: P('M76 180 Q110 226 146 180'), strings: P('M96 196 v30 M124 196 v30'),
  wing: P('M176 206 C196 180 206 150 198 116'), finger: P('M196 112 L182 92'),
  lower: P('M126 104 L174 112 L130 132 Z'), upper: P('M120 84 L184 94 L126 108 Z'), mouth: P('M132 112 L160 114 L136 124 Z'),
  cap: P('M68 56 C68 24 150 18 152 54 Z'), brim: P('M72 50 L34 44 L40 58 Z'),
};

export const LOAF = {
  wl: P('M-6 10 C-30 -4 -40 -2 -46 4 C-34 10 -22 16 -6 18 Z'),
  wr: P('M50 10 C74 -4 84 -2 90 4 C78 10 66 16 50 18 Z'),
  loaf: P('M-4 30 C-8 8 2 0 22 0 C42 0 52 8 48 30 Z'),
};

function sf(ctx, path, fill, lw = 3) { ctx.fillStyle = fill; ctx.fill(path); ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(path); }
function ell(ctx, x, y, rx, ry, fill, lw = 3) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7);
  ctx.fillStyle = fill; ctx.fill();
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
}

export function drawBird(ctx, type, x, y, k, dir, ph, o = {}) {
  const c = o.boss || { body: '#F4F1E8', wing: '#DCD6C6', neck: '#F4F1E8', head: '#F4F1E8' };
  ctx.save();
  ctx.translate(x, y);
  if (o.rot) ctx.rotate(o.rot);
  ctx.scale(dir * k, k * (o.roll != null ? o.roll : 1));
  ctx.translate(-66, -30);
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const a = o.still ? 0.2 : Math.sin(ph) * 0.55;
  const wing = c.wing;
  ctx.save(); ctx.translate(40, 38); ctx.rotate(a); ctx.translate(-40, -38); sf(ctx, G.wingB, wing); ctx.restore();
  sf(ctx, G.tail, type === 'speedster' || type === 'hustler' ? '#F4F1E8' : c.body);
  ell(ctx, 52, 44, 34, 15, c.body);
  if (type === 'hustler') {
    ctx.strokeStyle = '#F4F1E8'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(78, 32); ctx.lineTo(70, 56); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(24, 40); ctx.lineTo(62, 40); ctx.stroke();
  }
  if (type === 'speedster') {
    ctx.strokeStyle = '#D9DEE8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(22, 41); ctx.lineTo(84, 41); ctx.moveTo(24, 47); ctx.lineTo(82, 47); ctx.stroke();
  }
  if (type === 'armored' && o.hp === 2) {
    ctx.beginPath(); ctx.roundRect(36, 31, 38, 24, 7);
    ctx.fillStyle = '#C9D0DA'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    ctx.strokeStyle = '#F4F7FB'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(42, 36); ctx.lineTo(52, 36); ctx.stroke();
  }
  if (type === 'boss') {
    ctx.strokeStyle = o.bossCfg.trim; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(30, 54); ctx.lineTo(76, 54); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(60, 30); ctx.lineTo(56, 58); ctx.stroke();
    if (o.bossCfg.cop) { ctx.fillStyle = '#E8B04A'; ctx.beginPath(); ctx.arc(66, 38, 4, 0, 7); ctx.fill(); }
  }
  const neckPath = type === 'boss' ? G.bossNeck : G.neck;
  ctx.lineWidth = type === 'boss' ? 16 : 13; ctx.strokeStyle = INK; ctx.stroke(neckPath);
  if (type !== 'hustler') { ctx.lineWidth = type === 'boss' ? 9 : 8; ctx.strokeStyle = c.neck; ctx.stroke(neckPath); }
  if (type === 'speedster') { ctx.setLineDash([1, 4]); ctx.lineWidth = 3; ctx.strokeStyle = '#FFC83D'; ctx.stroke(G.chain); ctx.setLineDash([]); }
  if (type === 'armored') { ctx.setLineDash([2, 3]); ctx.lineWidth = 5; ctx.strokeStyle = '#FFC83D'; ctx.stroke(G.chain); ctx.setLineDash([]); }
  if (type === 'enforcer') { ell(ctx, 86, 36, 4.5, 4.5, '#FFC83D', 1.5); ell(ctx, 95, 31, 4.5, 4.5, '#FFC83D', 1.5); }
  if (type === 'boss' && o.stage <= 1) { ctx.setLineDash([3, 3]); ctx.lineWidth = 6; ctx.strokeStyle = '#D9DEE8'; ctx.stroke(P('M80 34 Q88 46 100 30')); ctx.setLineDash([]); ell(ctx, 88, 42, 5, 5, '#E8ECF4', 1.5); }
  ell(ctx, 108, 19, 10, 10, c.head);
  if (type === 'hustler') { ctx.lineWidth = 3; ctx.strokeStyle = '#F4F1E8'; ctx.stroke(G.chin); }
  sf(ctx, G.beak, type === 'armored' ? '#FFB43A' : '#FF8A2A', 2.5);
  if (type === 'boss') {
    ctx.fillStyle = '#F4F7FB'; ctx.fillRect(117, 19, 10, 3);
    ctx.fillStyle = '#7FD3E8'; ctx.fillRect(119, 19, 2, 2); ctx.fillRect(124, 20, 2, 2);
  }
  if (o.dead) {
    ctx.strokeStyle = type === 'hustler' ? '#F4F1E8' : INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(105, 13); ctx.lineTo(113, 20); ctx.moveTo(113, 13); ctx.lineTo(105, 20); ctx.stroke();
  } else if (type === 'enforcer') {
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.roundRect(100, 10, 19, 8, 3); ctx.fill();
    ctx.strokeStyle = '#FFC83D'; ctx.lineWidth = 1.5; ctx.stroke();
    if (o.dash) { ctx.strokeStyle = '#F4F1E8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(108, 12); ctx.lineTo(114, 12); ctx.stroke(); }
  } else if (type === 'speedster') {
    sf(ctx, G.visor, '#2E2763', 2);
  } else if (!(type === 'armored' && o.hp === 1) && !(type === 'boss' && o.stage >= 1)) {
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.roundRect(103, 12, 14, 6, 2); ctx.fill();
    ctx.strokeStyle = '#FFE08A'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(110, 14); ctx.lineTo(115, 14); ctx.stroke();
  } else { ell(ctx, 112, 16, 2, 2, INK, 0); }
  if (type === 'hustler') { ctx.fillStyle = INK; ctx.fill(G.cap); ctx.fill(G.brimBack); }
  if (type === 'armored' && o.hp === 2) {
    sf(ctx, G.bucket, '#6B7A3A', 2.5);
    ctx.fillStyle = '#3F4A22';
    [[102, 4], [110, 8], [114, 3]].forEach(p => { ctx.beginPath(); ctx.arc(p[0], p[1], 2, 0, 7); ctx.fill(); });
  }
  if (type === 'boss') {
    if (o.bossCfg.cop) { sf(ctx, G.copcap, '#1F3A8A', 2.5); sf(ctx, G.copbrim, '#111', 2); ell(ctx, 108, 4, 3, 3, '#E8B04A', 1); }
    else sf(ctx, G.crown, '#FFC83D', 2.5);
  }
  if (o.stagger) {
    ctx.fillStyle = '#FFE08A';
    for (let i = 0; i < 3; i++) {
      const an = o.now * 6 + i * 2.1;
      ctx.beginPath(); ctx.arc(108 + Math.cos(an) * 16, 2 + Math.sin(an) * 5, 3, 0, 7); ctx.fill();
    }
  }
  if (o.crew) drawDrip(ctx, type, o.crew, ph, o); // this level's crew drip
  ctx.save(); ctx.translate(53, 42); ctx.rotate(a); ctx.translate(-53, -42); sf(ctx, G.wingF, wing);
  if (type === 'hustler' || type === 'speedster') {
    ctx.strokeStyle = type === 'speedster' ? '#D9DEE8' : '#F4F1E8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(52, 24); ctx.lineTo(78, -6); ctx.stroke();
  }
  ctx.restore();
  ctx.lineWidth = 4; ctx.strokeStyle = '#FF8A2A'; ctx.stroke(G.feet);
  ctx.restore();
}

// middle-finger wing taunt bubble next to a live goose
export function drawFlip(ctx, x, y, k, dir, t) {
  const fade = t < 0.15 ? t / 0.15 : t > 0.55 ? Math.max(0, (0.9 - t) / 0.35) : 1;
  const wob = Math.sin(t * 22) * 0.12;
  ctx.save();
  ctx.translate(x + dir * 46 * k, y - 34 * k);
  ctx.rotate(wob);
  ctx.globalAlpha = fade;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.lineWidth = 11; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.moveTo(0, 10); ctx.quadraticCurveTo(4, 0, 6, -12); ctx.stroke();
  ctx.lineWidth = 6; ctx.strokeStyle = '#F4F1E8';
  ctx.beginPath(); ctx.moveTo(0, 10); ctx.quadraticCurveTo(4, 0, 6, -12); ctx.stroke();
  // knuckle bumps
  ctx.lineWidth = 8; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.moveTo(-1, 4); ctx.lineTo(-7, -1); ctx.moveTo(0, 8); ctx.lineTo(-8, 5); ctx.stroke();
  ctx.lineWidth = 4; ctx.strokeStyle = '#F4F1E8';
  ctx.beginPath(); ctx.moveTo(-1, 4); ctx.lineTo(-7, -1); ctx.moveTo(0, 8); ctx.lineTo(-8, 5); ctx.stroke();
  ctx.restore();
}

// The heckler pops out from one edge of the screen: bottom-right, bottom-left, the left or right
// side, or hanging upside down from the top. Returns where his speech bubble should go.
export function drawTauntGoose(ctx, taunt, W, H, S, L, nowMs) {
  const side = taunt.side || 'bottomRight';
  const sideways = side === 'left' || side === 'right';
  const k = S * (sideways ? 0.72 : 0.85);
  const p = taunt.t < 0.25 ? taunt.t / 0.25 : taunt.t > taunt.dur - 0.3 ? (taunt.dur - taunt.t) / 0.3 : 1;
  const slot = taunt.slot == null ? 0.5 : taunt.slot;
  const playTop = L.hudTop + 20 * S, playBot = H - L.tray - 20 * S;
  // edge point the goose rises from, and which way is "up" for him
  let ex, ey, ang;
  if (side === 'bottomLeft') { ex = W * 0.32; ey = playBot; ang = 0; }
  else if (side === 'left') { ex = 0; ey = playTop + (playBot - playTop) * (0.35 + slot * 0.3); ang = Math.PI / 2; }
  else if (side === 'right') { ex = W; ey = playTop + (playBot - playTop) * (0.35 + slot * 0.3); ang = -Math.PI / 2; }
  else if (side === 'top') { ex = W * (0.35 + slot * 0.3); ey = L.hudTop - 6 * S; ang = Math.PI; }
  else { ex = W * 0.68; ey = playBot; ang = 0; }
  const flip = side === 'bottomLeft' || side === 'left' ? -1 : 1; // face toward the middle
  // a bounty heckler keeps ducking down and popping back up, so he's hard to hit
  const dodge = taunt.bounty && !taunt.hit ? Math.max(0, Math.sin(taunt.t * 4.2 + 1)) : 0;
  const slide = (1 - p) * 300 * k + dodge * 150 * k;
  // local (sprite) point -> screen point
  const toScreen = (lx, ly) => {
    const fx = (lx - 110) * k * flip, fy = (ly - 230) * k + slide;
    return [ex + fx * Math.cos(ang) - fy * Math.sin(ang), ey + fx * Math.sin(ang) + fy * Math.cos(ang)];
  };
  ctx.save();
  ctx.translate(ex, ey); ctx.rotate(ang); ctx.translate(0, slide); ctx.scale(k * flip, k); ctx.translate(-110, -230);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  sf(ctx, T.body, '#D7262B', 5);
  ctx.lineWidth = 14; ctx.strokeStyle = '#A81C22'; ctx.stroke(T.hood);
  ctx.lineWidth = 44; ctx.strokeStyle = INK; ctx.stroke(T.neck);
  ctx.lineWidth = 34; ctx.strokeStyle = '#F4F1E8'; ctx.stroke(T.neck);
  ctx.lineWidth = 4; ctx.strokeStyle = '#F4F1E8'; ctx.stroke(T.strings);
  ctx.setLineDash([2, 9]); ctx.lineWidth = 9; ctx.strokeStyle = '#FFC83D'; ctx.stroke(T.chain); ctx.setLineDash([]);
  ell(ctx, 110, 214, 15, 15, '#FFC83D');
  ctx.fillStyle = INK; ctx.font = '20px Bungee, Impact, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.save(); ctx.translate(110, 215); ctx.scale(flip, 1); ctx.fillText('$', 0, 0); ctx.restore();
  const wob = Math.sin(taunt.t * 10) * 0.08;
  ctx.save(); ctx.translate(176, 206); ctx.rotate(wob); ctx.translate(-176, -206);
  ctx.lineWidth = 30; ctx.strokeStyle = INK; ctx.stroke(T.wing);
  ctx.lineWidth = 20; ctx.strokeStyle = '#D7262B'; ctx.stroke(T.wing);
  ctx.lineWidth = 14; ctx.strokeStyle = INK; ctx.stroke(T.finger);
  ctx.lineWidth = 7; ctx.strokeStyle = '#F4F1E8'; ctx.stroke(T.finger);
  ctx.restore();
  ell(ctx, 108, 80, 42, 42, '#F4F1E8', 5);
  const open = Math.abs(Math.sin(taunt.t * 14)) * 10;
  ctx.save(); ctx.translate(0, open);
  sf(ctx, T.lower, '#C7531A', 4);
  ctx.fillStyle = '#B3261E'; ctx.fill(T.mouth);
  ctx.restore();
  sf(ctx, T.upper, '#FF8A2A', 4);
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.roundRect(76, 64, 30, 17, 6); ctx.roundRect(112, 62, 34, 17, 6); ctx.fill();
  ctx.fill(T.cap); ctx.fill(T.brim);
  ctx.fillStyle = '#FFC83D'; ctx.beginPath(); ctx.arc(110, 38, 5, 0, 7); ctx.fill();
  ctx.restore();
  // bubble: next to his beak, pushed toward the middle of the screen
  const [hx, hy] = toScreen(150, 70);
  let bx = hx, by;
  if (side === 'top') by = hy + 150 * S;                // he's upside down: bubble well below his head
  else if (sideways) { by = hy + 110 * S; bx = hx + (side === 'left' ? 1 : -1) * 60 * S; } // below him, toward the middle
  else by = hy - 40 * S;
  const [cx0, cy0] = toScreen(108, 80); // head center
  const [tgx, tgy] = toScreen(112, 165);  // on his chest, under the bubble, for the price tag
  return { x: bx, y: by, ax: hx, ay: hy, p, hx: cx0, hy: cy0, hr: 42 * k, dodge, tagX: Math.max(80 * S, Math.min(W - 80 * S, tgx)), tagY: Math.max(L.hudTop + 20 * S, Math.min(H - L.tray - 20 * S, tgy)) };
}

export function drawLoaf(ctx, x, y, t, wings, k, bomb) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(k * 0.9, k * 0.9); ctx.translate(-22, -15);
  if (wings) {
    const f = 0.6 + Math.abs(Math.sin(t * 12)) * 0.6;
    ctx.save(); ctx.translate(0, 12); ctx.scale(1, f); ctx.translate(0, -12);
    sf(ctx, LOAF.wl, '#FFF3C4', 2.5); sf(ctx, LOAF.wr, '#FFF3C4', 2.5);
    ctx.restore();
  }
  sf(ctx, LOAF.loaf, wings ? '#F2A93B' : '#C98A45', 3);
  ctx.strokeStyle = '#FFE08A'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(8, 10); ctx.quadraticCurveTo(22, 4, 36, 10); ctx.stroke();
  if (bomb) {
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(22, 0); ctx.quadraticCurveTo(26, -10, 32, -12); ctx.stroke();
    ctx.fillStyle = Math.sin(t * 30) > 0 ? '#FFC83D' : '#FF6FB5';
    ctx.beginPath(); ctx.arc(33, -13, 4, 0, 7); ctx.fill();
  }
  ctx.restore();
}

export function drawDrone(ctx, x, y, t, S) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(S, S);
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-26, -18); ctx.lineTo(-26, -26); ctx.moveTo(26, -18); ctx.lineTo(26, -26); ctx.stroke();
  const sp = Math.cos(t * 40) * 16;
  ctx.lineWidth = 4; ctx.strokeStyle = '#F4F1E8';
  ctx.beginPath(); ctx.moveTo(-26 - sp, -27); ctx.lineTo(-26 + sp, -27); ctx.moveTo(26 - sp, -27); ctx.lineTo(26 + sp, -27); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-34, -18, 68, 36, 8);
  ctx.fillStyle = '#2A2452'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
  [-17, 17].forEach(cx => {
    ctx.beginPath(); ctx.arc(cx, 0, 11, 0, 7); ctx.fillStyle = '#FFC83D'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, 0, 4 + Math.abs(Math.sin(t * 10)) * 2, 0, 7); ctx.fillStyle = INK; ctx.fill();
  });
  ctx.restore();
}

export function drawReticle(ctx, x, y, style, k, a) {
  ctx.save();
  ctx.translate(x, y); ctx.globalAlpha = a; ctx.lineCap = 'round';
  const col = style === 'fire' || style === 'chain' ? '#FFC83D' : style === 'snap' ? '#FF6FB5' : '#F4F1E8';
  ctx.strokeStyle = INK; ctx.lineWidth = style === 'chain' ? 10 : 7;
  ctx.beginPath(); ctx.arc(0, 0, 22 * k, 0, 7); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = style === 'chain' ? 7 : 4;
  if (style === 'chain') ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.arc(0, 0, 22 * k, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  if (style === 'snap') {
    ctx.strokeStyle = '#7FD3E8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 13 * k, 0, 7); ctx.stroke();
    ctx.fillStyle = '#FF6FB5';
    ctx.beginPath(); ctx.moveTo(-14 * k, -24 * k); ctx.quadraticCurveTo(0, -42 * k, 14 * k, -24 * k); ctx.closePath(); ctx.fill();
    ctx.fillRect(-24 * k, -27 * k, 12 * k, 4 * k);
  }
  ctx.strokeStyle = col; ctx.lineWidth = 4;
  ctx.beginPath();
  [[0, -1], [0, 1], [-1, 0], [1, 0]].forEach(([dx, dy]) => {
    if (style === 'snap' && dy === -1) return;
    ctx.moveTo(dx * 12 * k, dy * 12 * k); ctx.lineTo(dx * 32 * k, dy * 32 * k);
  });
  ctx.stroke();
  ctx.restore();
}
