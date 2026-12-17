// Block Shop cosmetics: what the player has equipped. All of it is looks and sound only.
// Nothing here changes points, speed, hit boxes or difficulty (no pay-to-win).

export const SLOTS = ['crosshair', 'fx', 'shell', 'arena', 'voice', 'flair'];

// sku -> slot, so the shop knows where an item goes when equipped.
export const SLOT_OF = {
  xh_gold: 'crosshair', xh_graffiti: 'crosshair', xh_thermal: 'crosshair', xh_diamond: 'crosshair', xh_founder: 'crosshair',
  fx_confetti: 'fx', fx_bills: 'fx', fx_paint: 'fx',
  shell_garlic: 'shell', shell_bills: 'shell', shell_platinum: 'shell',
  arena_neon: 'arena', arena_rain: 'arena', arena_rooftop: 'arena',
  voice_808: 'voice', voice_trash: 'voice',
  flair_crown: 'flair', flair_flame: 'flair', flair_founder: 'flair',
};

// Shell skins: HUD shell colors, shot burst and tracer colors.
export const SHELL_SKINS = {
  shell_garlic:   { name: 'Flaming Garlic Bread', body: '#E9B160', cap: '#FF6A1F', burst: '#FFB347', trail: ['rgba(255,106,31,', 'rgba(255,214,120,'] },
  shell_bills:    { name: 'Dollar-Bill Clip',     body: '#7BC67E', cap: '#2E7D32', burst: '#C8F7C5', trail: ['rgba(46,125,50,', 'rgba(200,247,197,'] },
  shell_platinum: { name: 'Platinum Shells',      body: '#E5E9F0', cap: '#9AA5B8', burst: '#F4FBFF', trail: ['rgba(154,165,184,', 'rgba(244,251,255,'] },
};

export const FX_COLORS = {
  fx_confetti: ['#FF6FB5', '#FFC83D', '#7FD3E8', '#9BE15D', '#B48CFF'],
  fx_bills: ['#6FBF73', '#4E9F52', '#A5D6A7'],
  fx_paint: ['#FF2A85', '#00F5D4', '#FFE600', '#7B61FF'],
};

export const TRASH_TALK = [
  'YOU SHOOT LIKE A SCARECROW!', 'MY GRANDMA HONKS HARDER!', 'THAT AIM IS ON LAYAWAY!',
  'WRONG POND, ROOKIE!', 'CRUMBS ON YOUR SHIRT, NOT MY BEAK!', 'IS THAT A SHOTGUN OR A LEAF BLOWER?',
  'TRY AGAIN, PIGEON!', 'BREAD TAX IS DUE!',
];

let current = { crosshair: null, fx: null, shell: null, arena: null, voice: null, flair: null, adfree: false, founder: false, frenzy: false };
const listeners = new Set();

// equipped: { slot: sku }, owned: [sku]. Only owned items are applied.
export function setLoadout(equipped = {}, owned = []) {
  const has = new Set(owned || []);
  const next = { adfree: has.has('adfree') || has.has('founder'), founder: has.has('founder'), frenzy: has.has('mode_frenzy') };
  for (const slot of SLOTS) {
    const sku = equipped?.[slot];
    next[slot] = sku && SLOT_OF[sku] === slot && has.has(sku) ? sku : null;
  }
  current = next;
  listeners.forEach(fn => { try { fn(current); } catch { /* ignore */ } });
  return current;
}

export function loadout() { return current; }
export function onLoadout(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function shellSkin() { return SHELL_SKINS[current.shell] || null; }
