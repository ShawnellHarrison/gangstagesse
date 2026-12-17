export const THEMES = {
  dusk: { sky: ['#2E2A5E', '#463B7E', '#6C5297', '#9A6AA6', '#C9849F'], sun: '#F6C98A', city: '#2A2350', win: '#FFD98A', wall: '#5E5872', pond: '#2C4E7A', rip: '#5B82B0', reed: '#2E6E34', reed2: '#3E8A3A' },
  sunset: { sky: ['#7F79C4', '#A58CC9', '#D69BC0', '#F2AE9E', '#F8C68C'], sun: '#FFE0A0', city: '#6E5A9E', win: '#FFE08A', wall: '#8D8794', pond: '#4C79A8', rip: '#8FB6DE', reed: '#2F6B2E', reed2: '#3E8A3A' },
  night: { sky: ['#0F0D2A', '#191545', '#252061', '#332B76', '#443788'], sun: '#EDEAF4', city: '#100E2C', win: '#B8C4FF', wall: '#2C2844', pond: '#1C385A', rip: '#4A6E96', reed: '#245A2C', reed2: '#2F6E34' },
  // Block Shop arenas
  neon: { sky: ['#07051A', '#120A33', '#1E0F4A', '#2A0F5E', '#3B0F6E'], sun: '#FF4FD8', city: '#0B0820', win: '#00F5D4', wall: '#1E1838', pond: '#140F3A', rip: '#FF4FD8', reed: '#0F4D3A', reed2: '#127055', banner: '#00F5D4' },
  rain: { sky: ['#2B3142', '#363D52', '#424A61', '#4E5670', '#5A637E'], sun: '#9AA3B8', city: '#232838', win: '#FFD98A', wall: '#454B5C', pond: '#2A3A50', rip: '#8FA6C4', reed: '#2A5232', reed2: '#33623A' },
  rooftop: { sky: ['#6E3B5E', '#A8506A', '#E07A5F', '#F2A65A', '#FFD27A'], sun: '#FFF1B8', city: '#4A2846', win: '#FFE08A', wall: '#7A4E5E', pond: '#6A5A8E', rip: '#FFD27A', reed: '#3E5E2A', reed2: '#557A35' },
  dawn: { sky: ['#2E3A6E', '#5C5A9E', '#9A7AB0', '#E0989E', '#F8C68C'], sun: '#FFDFA0', city: '#3A3468', win: '#FFE8B0', wall: '#8A7E8E', pond: '#4C6E9A', rip: '#9AB6DE', reed: '#2F6B2E', reed2: '#3E8A3A' },
};

const INK = '#1A1633';

function lowrider(b, x, y, k) {
  b.save(); b.translate(x, y); b.scale(k, k); b.lineJoin = 'round';
  b.fillStyle = '#6B2FA0'; b.strokeStyle = INK; b.lineWidth = 3;
  b.beginPath();
  b.moveTo(-70, -6); b.lineTo(-62, -18); b.lineTo(-30, -20); b.lineTo(-18, -34);
  b.lineTo(22, -34); b.lineTo(36, -20); b.lineTo(68, -18); b.lineTo(74, -6);
  b.closePath(); b.fill(); b.stroke();
  b.fillStyle = '#7FD3E8';
  b.beginPath(); b.moveTo(-14, -21); b.lineTo(-6, -31); b.lineTo(18, -31); b.lineTo(28, -21); b.closePath(); b.fill();
  b.strokeStyle = '#FFC83D'; b.lineWidth = 2;
  b.beginPath(); b.moveTo(-60, -12); b.lineTo(64, -12); b.stroke();
  [-42, 44].forEach(cx => {
    b.fillStyle = INK; b.beginPath(); b.arc(cx, -4, 11, 0, 7); b.fill();
    b.fillStyle = '#D9DEE8'; b.beginPath(); b.arc(cx, -4, 6, 0, 7); b.fill();
  });
  b.restore();
}

export function buildLayers(bgC, fgC, W, H, DPR, S, L, themeName) {
  const th = THEMES[themeName] || THEMES.dusk;
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  bgC.width = Math.round(W * DPR); bgC.height = Math.round(H * DPR);
  fgC.width = bgC.width; fgC.height = bgC.height;

  const b = bgC.getContext('2d');
  b.setTransform(DPR, 0, 0, DPR, 0, 0);
  const bandH = L.wallTop / th.sky.length;
  th.sky.forEach((c, i) => { b.fillStyle = c; b.fillRect(0, i * bandH, W, bandH + 1); });
  b.fillStyle = th.sun;
  b.beginPath(); b.arc(W * 0.76, L.wallTop - bandH * 0.9, 46 * S, 0, 7); b.fill();
  b.fillStyle = 'rgba(255,255,255,.18)';
  for (let i = 0; i < 4; i++) {
    const x = r() * W, y = r() * bandH * 2.5 + 30;
    b.beginPath();
    b.ellipse(x, y, 60 * S, 12 * S, 0, 0, 7);
    b.ellipse(x + 30 * S, y - 8 * S, 34 * S, 11 * S, 0, 0, 7);
    b.fill();
  }
  b.fillStyle = th.city;
  let x = 0; const wins = [];
  while (x < W) {
    const w = (30 + r() * 40) * S, h = (40 + r() * 120) * S;
    b.fillRect(x, L.wallTop - h, w + 1, h);
    for (let k = 0; k < 4; k++) if (r() < 0.6) wins.push([x + 6 * S + r() * (w - 14 * S), L.wallTop - h + 8 * S + r() * (h - 20 * S)]);
    x += w;
  }
  b.fillStyle = th.win;
  wins.forEach(p => b.fillRect(p[0], p[1], 6 * S, 8 * S));
  b.strokeStyle = '#3B3348'; b.lineWidth = 2;
  b.beginPath(); b.moveTo(0, L.wallTop - 26 * S); b.lineTo(W, L.wallTop - 26 * S);
  for (let px = 0; px < W; px += 36 * S) { b.moveTo(px, L.wallTop - 30 * S); b.lineTo(px, L.wallTop); }
  b.stroke();

  // graffiti retaining wall with drip banner
  b.fillStyle = th.wall; b.fillRect(0, L.wallTop, W, L.wallBot - L.wallTop);
  const midY = (L.wallTop + L.wallBot) / 2;
  b.font = `${Math.round(30 * S)}px Bungee, Impact, sans-serif`;
  b.textBaseline = 'middle';
  // drip "GANGTA GEESE" banner across the middle
  const bannerText = 'GANGTA GEESE';
  const bw = b.measureText(bannerText).width;
  b.globalAlpha = 0.95;
  b.fillStyle = th.banner || '#FF4FA3';
  b.save();
  b.translate(W / 2, midY - 10 * S);
  b.rotate(-0.015);
  b.fillText(bannerText, -bw / 2, 0);
  // drips under a few letters
  b.fillStyle = th.banner || '#FF4FA3';
  for (let i = 0; i < bannerText.length; i += 3) {
    const lx = -bw / 2 + b.measureText(bannerText.slice(0, i)).width + 6 * S;
    const len = (10 + r() * 22) * S;
    b.fillRect(lx, 8 * S, 3 * S, len);
  }
  b.restore();
  // smaller tags either side
  const tags = [['CREW', '#FFC83D'], ['BLOCK', '#FF6FB5'], ['CRUMBS', '#9BE38A'], ['GOOSE', '#7FD3E8']];
  let ti = 0;
  const tagFont = `${Math.round(26 * S)}px Bungee, Impact, sans-serif`;
  b.font = tagFont;
  let tx = 10 * S;
  const sideW = (W - bw - 40 * S) / 2;
  while (tx < sideW && ti < 6) {
    const t = tags[ti++ % tags.length];
    b.globalAlpha = 0.8; b.fillStyle = t[1];
    b.fillText(t[0], tx, midY + 26 * S + (r() - 0.5) * 8 * S);
    tx += b.measureText(t[0]).width + 26 * S;
  }
  let tx2 = W - sideW;
  while (tx2 < W - 10 * S && ti < 12) {
    const t = tags[ti++ % tags.length];
    b.globalAlpha = 0.8; b.fillStyle = t[1];
    b.fillText(t[0], tx2, midY + 26 * S + (r() - 0.5) * 8 * S);
    tx2 += b.measureText(t[0]).width + 26 * S;
  }
  b.globalAlpha = 1;

  [0.12, 0.8].forEach(fx => {
    const bx = W * fx - 36 * S, by = L.wallBot - 12 * S;
    b.fillStyle = '#A06A33'; b.strokeStyle = INK; b.lineWidth = 2;
    b.fillRect(bx, by - 10 * S, 72 * S, 7 * S); b.strokeRect(bx, by - 10 * S, 72 * S, 7 * S);
    b.fillRect(bx, by, 72 * S, 7 * S); b.strokeRect(bx, by, 72 * S, 7 * S);
    b.fillStyle = INK;
    b.beginPath(); b.arc(bx + 10 * S, by + 10 * S, 4 * S, 0, 7); b.arc(bx + 62 * S, by + 10 * S, 4 * S, 0, 7); b.fill();
  });
  b.fillStyle = th.pond; b.fillRect(0, L.wallBot, W, H - L.wallBot);
  // lily pads
  b.fillStyle = '#5E9E4A';
  for (let i = 0; i < 8; i++) {
    const lx = r() * W, ly = L.wallBot + 30 * S + r() * (H - L.wallBot) * 0.5;
    b.beginPath(); b.ellipse(lx, ly, (12 + r() * 10) * S, (5 + r() * 4) * S, r() * 0.6, 0.3, 6.1); b.fill();
    b.fillStyle = 'rgba(0,0,0,.15)';
    b.beginPath(); b.moveTo(lx, ly); b.lineTo(lx + 14 * S, ly - 5 * S); b.lineTo(lx + 14 * S, ly + 2 * S); b.closePath(); b.fill();
    b.fillStyle = '#5E9E4A';
  }
  b.strokeStyle = th.rip; b.lineWidth = 3; b.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const y = L.wallBot + 16 * S + r() * (H - L.wallBot - 40 * S), x0 = r() * W;
    b.beginPath(); b.moveTo(x0, y); b.lineTo(x0 + (30 + r() * 70) * S, y); b.stroke();
  }

  // foreground reeds
  const f = fgC.getContext('2d');
  f.setTransform(DPR, 0, 0, DPR, 0, 0);
  f.clearRect(0, 0, W, H);
  const n = Math.ceil(W / (14 * S));
  for (let i = 0; i < n; i++) {
    const bx = i * 14 * S + r() * 8 * S, edge = Math.abs(bx / W - 0.5) * 2;
    const top = H - (H - L.reedTop) * (0.45 + 0.55 * edge) * (0.7 + r() * 0.3) - 20 * S;
    f.fillStyle = r() < 0.5 ? th.reed : th.reed2;
    f.beginPath();
    f.moveTo(bx - 7 * S, H);
    f.quadraticCurveTo(bx + (r() - 0.5) * 20 * S, (top + H) / 2, bx + (r() - 0.5) * 16 * S, top);
    f.lineTo(bx + 7 * S, H); f.fill();
    if (r() < 0.3) {
      f.strokeStyle = th.reed; f.lineWidth = 4 * S; f.lineCap = 'round';
      const cx = bx + (r() - 0.5) * 6 * S, ct = top - 24 * S;
      f.beginPath(); f.moveTo(cx, H); f.lineTo(cx, ct); f.stroke();
      f.fillStyle = '#7A4A22'; f.strokeStyle = '#2A1C0E'; f.lineWidth = 2;
      f.beginPath(); f.roundRect(cx - 5 * S, ct, 10 * S, 28 * S, 5 * S); f.fill(); f.stroke();
    }
  }
}
