// Weapons: each one has its own feel, and certain levels suit each one.
//  Crumb Shotgun: 3 shells, wide shot. Everyday piece.
//  Tommy Gun: hold to spray. Small, weak shots; hits don't build the multiplier, misses cost nothing.
//             Best on SWARM levels. Geese scatter if you hold the trigger too long.
//  Butter Knife: thrown. Slow, tiny hit area, but it flies through every goose in its path.
//             Best on CONGA LINE levels. A goose that sees it coming dodges once.

export const WEAPONS = {
  shotgun: { name: 'CRUMB SHOTGUN', short: 'SHOTGUN', max: 3, reload: 0.8, unlock: 1 },
  tommy: { name: 'TOMMY GUN', short: 'TOMMY', max: 24, reload: 1.8, rate: 0.1, radius: 28, unlock: 6 },
  knife: { name: 'BUTTER KNIFE', short: 'KNIFE', max: 2, reload: 1.1, cooldown: 0.45, radius: 30, speed: 1500, unlock: 11 },
};
export const WEAPON_ORDER = ['shotgun', 'tommy', 'knife'];

// Level types that suit a weapon (boss levels never get one).
export function levelKind(round) {
  if (round < 1 || round % 5 === 0) return null;
  if (round === 6 || (round >= 13 && round % 4 === 1)) return 'swarm'; // 6, 13, 17, 21 …
  if (round === 11 || (round >= 14 && round % 4 === 3)) return 'conga'; // 11, 19, 23 …
  if (round >= 14 && round % 4 === 2) return 'bats'; // 14, 18, 22 … bats land on the lens
  return null;
}
export const BEST_FOR = { swarm: 'tommy', conga: 'knife' };

export function unlockedWeapons(best) {
  return WEAPON_ORDER.filter(w => (best || 0) >= WEAPONS[w].unlock);
}

// A butter knife spinning end over end, drawn at (x, y).
export function drawKnife(ctx, x, y, angle, S) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle); ctx.scale(S, S);
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#E5E9F0'; ctx.strokeStyle = '#1A1633'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-4, -2); ctx.lineTo(20, -4); ctx.quadraticCurveTo(28, 0, 20, 4); ctx.lineTo(-4, 3); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#FFF3C4'; ctx.fillRect(2, -1.5, 14, 1.5); // butter smear
  ctx.fillStyle = '#C8A165';
  ctx.beginPath(); ctx.roundRect(-22, -4, 18, 8, 3); ctx.fill(); ctx.stroke();
  ctx.restore();
}
