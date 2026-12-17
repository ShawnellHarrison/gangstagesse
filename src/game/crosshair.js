// Rank-ordered crosshair styles (index = rankIdx from save.js)
export const XH_STYLES = ['default', 'neon', 'gold_chain', 'golden_shell', 'diamond_grill'];

export function getReticlePalette(style, multiplier) {
  if (multiplier >= 10) {
    return {
      primary: '#ff2a85',
      secondary: '#ffe600',
      glow: 'rgba(255, 42, 133, 0.55)',
      ringDash: [10, 6],
    };
  }

  switch (style) {
    case 'neon':
      return { primary: '#00f5d4', secondary: '#ffbe0b', glow: 'rgba(0, 245, 212, 0.45)', ringDash: [8, 6] };
    case 'gold_chain':
      return { primary: '#fbbf24', secondary: '#f59e0b', glow: 'rgba(251, 191, 36, 0.5)', ringDash: [] };
    case 'golden_shell':
      return { primary: '#fde047', secondary: '#fb7185', glow: 'rgba(253, 224, 71, 0.55)', ringDash: [12, 5] };
    // Block Shop crosshairs (looks only)
    case 'xh_gold':
      return { primary: '#FFD24A', secondary: '#B8860B', glow: 'rgba(255, 210, 74, 0.6)', ringDash: [3, 3], chain: true };
    case 'xh_graffiti':
      return { primary: '#FF2A85', secondary: '#00F5D4', glow: 'rgba(255, 42, 133, 0.5)', ringDash: [14, 4, 2, 4], drips: true };
    case 'xh_thermal':
      return { primary: '#FF5A1F', secondary: '#FFE14D', glow: 'rgba(255, 90, 31, 0.55)', ringDash: [], thermal: true };
    case 'xh_diamond':
      return { primary: '#DFF6FF', secondary: '#7FD3E8', glow: 'rgba(223, 246, 255, 0.75)', ringDash: [5, 3], sparkle: true };
    case 'xh_founder':
      return { primary: '#B48CFF', secondary: '#FFC83D', glow: 'rgba(180, 140, 255, 0.65)', ringDash: [10, 3], sparkle: true, chain: true };
    case 'diamond_grill':
      return { primary: '#e0f2fe', secondary: '#facc15', glow: 'rgba(224, 242, 254, 0.65)', ringDash: [6, 4] };
    default:
      return { primary: '#facc15', secondary: '#ffffff', glow: 'rgba(250, 204, 21, 0.35)', ringDash: [] };
  }
}

export function createCrosshair(style = 'default') {
  return {
    x: 0, y: 0, visible: false, recoil: 0, hitPulse: 0, missShake: 0,
    multiplier: 1, style, feverActive: false,
    fingerOffsetY: -18, // lift above touch point so thumbs don't block sightlines
  };
}

export function triggerCrosshairShot(state, rawX, rawY, isTouch, outcome) {
  const aimX = rawX;
  const aimY = isTouch ? rawY + state.fingerOffsetY : rawY;

  state.x = aimX;
  state.y = aimY;
  state.visible = true;
  state.recoil = 1;

  if (outcome === 'hit') {
    state.hitPulse = 1;
    state.missShake = 0;
  } else {
    state.hitPulse = 0;
    state.missShake = 1;
  }

  return { aimX, aimY };
}

export function updateCrosshair(state, dtSeconds, multiplier, feverActive) {
  state.multiplier = multiplier;
  state.feverActive = feverActive;

  const decay = Math.min(1, dtSeconds * 8.5);
  state.recoil = Math.max(0, state.recoil - decay);
  state.hitPulse = Math.max(0, state.hitPulse - decay * 1.15);
  state.missShake = Math.max(0, state.missShake - decay * 1.2);
}

export function drawCrosshair(ctx, state, timeSeconds) {
  if (!state.visible) return;

  const palette = getReticlePalette(state.style, state.multiplier);
  const shakeX = state.missShake > 0 ? Math.sin(timeSeconds * 65) * 7 * state.missShake : 0;
  const shakeY = state.missShake > 0 ? Math.cos(timeSeconds * 55) * 5 * state.missShake : 0;

  const cx = state.x + shakeX;
  const cy = state.y + shakeY;

  // Base radius expands slightly during recoil, contracts on hit lock
  const baseRadius = state.feverActive ? 34 : 28;
  const radius = baseRadius + state.recoil * 10 - state.hitPulse * 5;
  const gap = Math.max(6, radius * 0.34 + state.recoil * 6);
  const tickLen = Math.max(10, radius * 0.45);

  ctx.save();
  ctx.translate(cx, cy);

  // Outer heat / fever aura
  if (state.multiplier >= 3.5 || state.feverActive) {
    ctx.beginPath();
    ctx.arc(0, 0, radius + 7 + Math.sin(timeSeconds * 16) * 2.5, 0, Math.PI * 2);
    ctx.strokeStyle = palette.glow;
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Hit confirmation starburst ring
  if (state.hitPulse > 0.02) {
    ctx.beginPath();
    ctx.arc(0, 0, radius * (1.45 - state.hitPulse * 0.45), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 255, 255, ${state.hitPulse * 0.9})`;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Rotating outer tactical ring
  ctx.save();
  ctx.rotate(timeSeconds * (state.multiplier >= 5 ? 3.2 : 1.2));
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.setLineDash(palette.ringDash);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Four directional ticks with dark outline for contrast over pond & sky
  const angles = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2];
  for (const angle of angles) {
    const x1 = Math.cos(angle) * gap;
    const y1 = Math.sin(angle) * gap;
    const x2 = Math.cos(angle) * (gap + tickLen);
    const y2 = Math.sin(angle) * (gap + tickLen);

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = state.hitPulse > 0.2 ? '#ffffff' : palette.secondary;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Shop crosshair extras
  if (palette.thermal) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 0.9);
    g.addColorStop(0, 'rgba(255, 60, 20, 0.35)'); g.addColorStop(1, 'rgba(255, 60, 20, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, radius * 0.9, 0, Math.PI * 2); ctx.fill();
  }
  if (palette.drips) {
    ctx.fillStyle = palette.primary;
    [-0.6, 0.15, 0.7].forEach((a, i) => {
      const x = Math.cos(Math.PI / 2 + a) * radius, y = Math.sin(Math.PI / 2 + a) * radius;
      const len = 6 + ((timeSeconds * 3 + i) % 1) * 7;
      ctx.fillRect(x - 1.5, y, 3, len); ctx.beginPath(); ctx.arc(x, y + len, 2.4, 0, Math.PI * 2); ctx.fill();
    });
  }
  if (palette.chain) {
    ctx.strokeStyle = palette.secondary; ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 + timeSeconds * 0.5;
      ctx.beginPath(); ctx.ellipse(Math.cos(a) * (radius + 5), Math.sin(a) * (radius + 5), 3.2, 2, a, 0, Math.PI * 2); ctx.stroke();
    }
  }
  if (palette.sparkle) {
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const tw = 0.5 + 0.5 * Math.sin(timeSeconds * 6 + i * 1.7);
      const s = 3 + tw * 4, x = Math.cos(a) * (radius + 8), y = Math.sin(a) * (radius + 8);
      ctx.fillStyle = `rgba(255,255,255,${0.4 + tw * 0.6})`;
      ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.3, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.3, y); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x, y + s * 0.3); ctx.lineTo(x + s, y); ctx.lineTo(x, y - s * 0.3); ctx.closePath(); ctx.fill();
    }
  }

  // Center precision pip
  ctx.beginPath();
  ctx.arc(0, 0, state.hitPulse > 0.1 ? 4.5 : 3, 0, Math.PI * 2);
  ctx.fillStyle = state.hitPulse > 0.1 ? '#ffffff' : palette.primary;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#090d16';
  ctx.stroke();

  // Multiplier badge when >= 2.0x
  if (state.multiplier >= 2) {
    const label = `${state.multiplier.toFixed(1)}x`;
    ctx.font = '900 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#090d16';
    ctx.strokeText(label, 0, radius + 8);
    ctx.fillStyle = palette.secondary;
    ctx.fillText(label, 0, radius + 8);
  }

  ctx.restore();
}
