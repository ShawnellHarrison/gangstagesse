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
