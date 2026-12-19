// Every level a new crew rolls up: new drip, new name, new trash talk.
// Looks only: a goose's type (points, speed, armor) never changes, so players can still read it.
// Boss levels keep their boss. After the first lap the crews come back "REMIXED" with new colors
// and extra drip, so the flock keeps getting flashier the deeper you go.

const INK = '#1A1633';

export const CREWS = [
  { name: 'THE BREAD BANDITS', color: '#FFC83D', items: ['bigchain'],
    lines: ['CRUMBS OR CONSEQUENCES!', 'THIS BREAD IS SPOKEN FOR!', 'WE RUN THIS BAKERY!'] },
  { name: 'LIL HONK & THE POND BOYS', color: '#E53935', items: ['bandana', 'toothpick'],
    lines: ["WE DON'T QUACK, WE NEGOTIATE!", 'POND BOYS FOR LIFE!', 'LIL HONK SAID MOVE!'] },
  { name: 'THE GRILLZ GANG', color: '#FFC83D', items: ['grill', 'earring'],
    lines: ['SMILE FOR THE CAMERA, PLAYA!', 'MY BEAK COST MORE THAN YOUR CAR!', 'BLINDED BY THE SHINE!'] },
  { name: 'THE FUR COAT FELLAS', color: '#9C6ADE', items: ['furcoat', 'bigchain'],
    lines: ["IT'S 80 DEGREES. WE DON'T CARE!", 'MINK ON MINK ON MINK!', 'TOO FLY TO SWEAT!'] },
  { name: 'THE DURAG DIVISION', color: '#1E88E5', items: ['durag', 'toothpick'],
    lines: ['WAVES ON DECK!', 'RESPECT THE 360s!', "DON'T TOUCH THE DURAG!"] },
  { name: 'THE TRACKSUIT MOB', color: '#2E7D32', items: ['tracksuit', 'bigchain'],
    lines: ['MATCHING FITS, MATCHING ATTITUDES!', 'THREE STRIPES, ZERO MERCY!', 'DRESSED TO FLEE!'] },
  { name: 'THE BOOMBOX BRIGADE', color: '#FF6FB5', items: ['boombox', 'bandana'],
    lines: ['TURN IT UP!', 'THE BASS IS FOR YOU!', 'HONK TO THE BEAT!'] },
  { name: 'THE FANNY PACK FAMILY', color: '#00C2A8', items: ['fannypack', 'earring'],
    lines: ['SNACKS SECURED!', 'FAMILY OVER EVERYTHING!', 'UNCLE GOOSE GOT THE AUX!'] },
  { name: 'THE CRUMB SYNDICATE', color: '#B71C1C', items: ['furcoat', 'grill', 'toothpick'],
    lines: ['ORGANIZED. FEATHERED. HUNGRY.', 'THE BOSS SENDS HIS REGARDS!', 'NOTHING PERSONAL, JUST CRUMBS!'] },
];

const REMIX_COLORS = ['#00E5FF', '#FF3D00', '#C6FF00', '#D500F9', '#FFD600', '#FF4081', '#76FF03', '#651FFF', '#FF9100'];
const EXTRA = ['earring', 'toothpick', 'bigchain', 'grill', 'bandana', 'fannypack', 'earring', 'tracksuit', 'boombox'];

const isBoss = r => r % 5 === 0;

// Crew for a level (null on boss levels).
export function crewOf(round) {
  if (round < 1 || isBoss(round)) return null;
  const n = round - 1 - Math.floor((round - 1) / 5); // count of non-boss levels before this one
  const base = CREWS[n % CREWS.length];
  const lap = Math.floor(n / CREWS.length);
  if (lap === 0) return base;
  const i = n % CREWS.length;
  const items = [...base.items];
  for (let k = 0; k < Math.min(lap, 2); k++) {
    const add = EXTRA[(i + k * 3) % EXTRA.length];
    if (!items.includes(add)) items.push(add);
  }
  return {
    ...base,
    name: base.name + (lap === 1 ? ' (REMIX)' : ` (REMIX ${lap})`),
    color: REMIX_COLORS[(i + lap) % REMIX_COLORS.length],
    items,
  };
}

// Types that already wear something on the head (so no durag on top of it).
const HATTED = t => t === 'hustler' || t === 'speedster' || t === 'boss';

// Items are drawn 40% larger around these points so the drip reads at phone size.
const ANCHOR = {
  bigchain: [93, 38], bandana: [93, 31], toothpick: [126, 24], grill: [122, 22], earring: [103, 25],
  furcoat: [82, 36], boombox: [41, 62], fannypack: [59, 54],
};

// Drawn in drawBird's sprite space (body centered ~52,44; head ~108,19; beak 116-134).
export function drawDrip(ctx, type, crew, ph, o = {}) {
  if (!crew) return;
  const c = crew.color;
  const stroke = (lw, col) => { ctx.lineWidth = lw; ctx.strokeStyle = col; };
  for (const it of crew.items) {
    ctx.save();
    const an = ANCHOR[it];
    if (an) { ctx.translate(an[0], an[1]); ctx.scale(1.4, 1.4); ctx.translate(-an[0], -an[1]); }
    switch (it) {
      case 'bigchain': {
        ctx.setLineDash([4, 2]); stroke(7, INK); ctx.beginPath(); ctx.moveTo(82, 30); ctx.quadraticCurveTo(92, 52, 104, 26); ctx.stroke();
        stroke(4.5, '#FFC83D'); ctx.stroke(); ctx.setLineDash([]);
        // bread-slice medallion
        ctx.beginPath(); ctx.moveTo(89, 47); ctx.quadraticCurveTo(88, 40, 94, 40); ctx.quadraticCurveTo(100, 40, 99, 47); ctx.lineTo(99, 51); ctx.lineTo(89, 51); ctx.closePath();
        ctx.fillStyle = '#FFC83D'; ctx.fill(); stroke(1.8, INK); ctx.stroke();
        ctx.fillStyle = INK; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('$', 94, 49.5);
        break;
      }
      case 'bandana': {
        ctx.beginPath(); ctx.moveTo(84, 30); ctx.lineTo(102, 25); ctx.lineTo(95, 40); ctx.closePath();
        ctx.fillStyle = c; ctx.fill(); stroke(2, INK); ctx.stroke();
        ctx.fillStyle = '#FFFFFF'; [[92, 30], [96, 29], [94, 34]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 1.1, 0, 7); ctx.fill(); });
        break;
      }
      case 'toothpick': {
        stroke(2, '#C8A165'); ctx.beginPath(); ctx.moveTo(126, 24); ctx.lineTo(141, 29 + Math.sin(ph * 0.5) * 1.5); ctx.stroke();
        break;
      }
      case 'grill': {
        ctx.fillStyle = '#FFC83D'; ctx.fillRect(117, 20.5, 11, 3.2);
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(119, 20.8, 1.6, 1.6); ctx.fillRect(124, 20.8, 1.6, 1.6);
        stroke(1, INK); ctx.strokeRect(117, 20.5, 11, 3.2);
        break;
      }
      case 'earring': {
        ctx.beginPath(); ctx.arc(103, 26, 2.6, 0, 7); stroke(1.8, '#FFC83D'); ctx.stroke();
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(103, 28.6, 1.3, 0, 7); ctx.fill();
        break;
      }
      case 'durag': {
        if (HATTED(type) || (type === 'armored' && o.hp === 2)) break;
        ctx.beginPath(); ctx.moveTo(97, 15); ctx.bezierCurveTo(97, 3, 118, 2, 119, 13); ctx.closePath();
        ctx.fillStyle = c; ctx.fill(); stroke(2, INK); ctx.stroke();
        const sway = Math.sin(ph) * 3;
        stroke(4, c); ctx.beginPath(); ctx.moveTo(98, 13); ctx.quadraticCurveTo(90, 14 + sway, 82, 18 + sway); ctx.stroke();
        stroke(1.5, INK); ctx.stroke();
        break;
      }
      case 'furcoat': {
        ctx.fillStyle = c;
        for (let i = 0; i < 7; i++) {
          const x = 70 + i * 4, y = 34 + Math.abs(3 - i) * 1.6;
          ctx.beginPath(); ctx.arc(x, y, 4.2, 0, 7); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,.55)';
        for (let i = 0; i < 7; i += 2) { ctx.beginPath(); ctx.arc(70 + i * 4, 32 + Math.abs(3 - i) * 1.6, 1.4, 0, 7); ctx.fill(); }
        break;
      }
      case 'tracksuit': {
        ctx.beginPath(); ctx.ellipse(52, 44, 33, 14, 0, 0, 7); ctx.clip();
        stroke(3, c); ctx.beginPath(); ctx.moveTo(18, 49); ctx.lineTo(86, 49); ctx.moveTo(18, 53); ctx.lineTo(86, 53); ctx.stroke();
        stroke(2, '#FFFFFF'); ctx.beginPath(); ctx.moveTo(18, 51); ctx.lineTo(86, 51); ctx.stroke();
        break;
      }
      case 'boombox': {
        ctx.beginPath(); ctx.roundRect(26, 58, 30, 15, 3); ctx.fillStyle = '#2B2B3A'; ctx.fill(); stroke(2, INK); ctx.stroke();
        const thump = 1 + Math.max(0, Math.sin(ph * 2)) * 0.25;
        [33, 49].forEach(x => { ctx.beginPath(); ctx.arc(x, 65.5, 4.5 * thump, 0, 7); ctx.fillStyle = c; ctx.fill(); stroke(1.5, INK); ctx.stroke(); });
        stroke(2, '#9AA5B8'); ctx.beginPath(); ctx.moveTo(30, 58); ctx.lineTo(34, 54); ctx.lineTo(48, 54); ctx.lineTo(52, 58); ctx.stroke();
        break;
      }
      case 'fannypack': {
        stroke(2.5, INK); ctx.beginPath(); ctx.moveTo(40, 30); ctx.lineTo(58, 57); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(50, 49, 18, 10, 4); ctx.fillStyle = c; ctx.fill(); stroke(2, INK); ctx.stroke();
        stroke(1.2, '#FFFFFF'); ctx.beginPath(); ctx.moveTo(53, 53); ctx.lineTo(65, 53); ctx.stroke();
        break;
      }
      default: break;
    }
    ctx.restore();
  }
}
