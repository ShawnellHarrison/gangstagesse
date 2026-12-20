import { RANKS, fmt } from '../game/save.js';
import { TYPES, BOSSES } from '../game/types.js';
import { SHELL_SKINS } from '../game/cosmetics.js';
import { cfg } from '../game/settings.js';
import { Credit } from './Credit.jsx';

const gooseIcon = (fill, label) => (
  <svg role="img" aria-label={label} width="20" height="20" viewBox="0 0 26 26">
    <path d="M4 18 C4 12 10 11 14 13 C14 8 15 5 19 4 L24 5 L19 7 C18 9 18 12 19 15 C21 20 15 23 9 22 C6 22 4 20 4 18 Z" fill={fill} stroke="#1A1633" strokeWidth="1" />
  </svg>
);

const TRACK = { h: ['#3DDC6B', 'Knocked out'], m: ['#FF4D4D', 'Escaped'], r: ['#F4F1E8', 'Incoming'] };
const BUFF_LABEL = { scatter: 'SCATTER', slow: 'SLOW-MO', fever: 'FEVER' };

export function TopBar({ hud, save, onPause, onMusic }) {
  return (
    <div className="top" role="status" aria-label="Game status">
      <button className="ib" onClick={e => { e.stopPropagation(); e.preventDefault(); onPause(e); }} onPointerDown={e => e.stopPropagation()} aria-label="Pause">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <rect x="5" y="4" width="5" height="16" rx="1.5" /><rect x="14" y="4" width="5" height="16" rx="1.5" />
        </svg>
      </button>
      <div className="pane">
        <div>
          <div className="disp score" style={hud.fever ? { color: '#FFE14D' } : null}>{fmt(hud.score)}</div>
          <div className="sub">{hud.frenzy ? 'FRENZY · ' : ''}MULT {hud.mult}x · ROUND {hud.round}{hud.stage ? <span className="stg"> · {hud.stage}</span> : null}</div>
        </div>
        <div className="r">
          <span className="hi">HIGH {fmt(Math.max(save.high, hud.score))}</span>
          <span className="chip">{hud.buff ? BUFF_LABEL[hud.buff.kind] + ' ' + hud.buff.t + 's' : ''}</span>
        </div>
      </div>
    </div>
  );
}

const WEAPON_LABEL = { shotgun: 'SHELLS', tommy: 'TOMMY', knife: 'KNIVES' };

function WeaponIcon({ w }) {
  if (w === 'tommy') return (
    <svg width="34" height="22" viewBox="0 0 34 22" aria-hidden="true">
      <rect x="2" y="6" width="22" height="6" rx="2" fill="#7A5230" stroke="#1A1633" strokeWidth="1.5" />
      <rect x="22" y="7" width="11" height="3" fill="#2B2B3A" stroke="#1A1633" strokeWidth="1" />
      <circle cx="12" cy="15" r="5" fill="#2B2B3A" stroke="#1A1633" strokeWidth="1.5" />
      <rect x="6" y="11" width="3" height="8" rx="1" fill="#7A5230" stroke="#1A1633" strokeWidth="1" />
    </svg>
  );
  if (w === 'knife') return (
    <svg width="34" height="22" viewBox="0 0 34 22" aria-hidden="true">
      <path d="M14 9 L28 8 Q33 11 28 14 L14 13 Z" fill="#E5E9F0" stroke="#1A1633" strokeWidth="1.5" />
      <rect x="2" y="8.5" width="12" height="5" rx="2" fill="#C8A165" stroke="#1A1633" strokeWidth="1.5" />
    </svg>
  );
  return (
    <svg width="34" height="22" viewBox="0 0 34 22" aria-hidden="true">
      <rect x="2" y="8" width="30" height="5" rx="2" fill="#2B2B3A" stroke="#1A1633" strokeWidth="1.5" />
      <path d="M2 10 L-2 18 L6 18 L9 12 Z" transform="translate(4 0)" fill="#7A5230" stroke="#1A1633" strokeWidth="1.5" />
    </svg>
  );
}

// Weapon slot: shows the weapon and its ammo; tap to switch (when more than one is unlocked).
function WeaponSlot({ hud, onWeapon }) {
  const w = hud.weapon || 'shotgun';
  const max = hud.ammoMax || 3;
  const reloading = hud.reloading > 0;
  const many = (hud.weapons || []).length > 1;
  const label = reloading ? 'RELOAD' : hud.frenzy ? 'FRENZY' : hud.fever ? 'FEVER' : WEAPON_LABEL[w];
  let ammo;
  if (w === 'tommy') {
    const pct = hud.fever ? 100 : reloading ? hud.reloading * 100 : (hud.shells / max) * 100;
    ammo = <span className="drum"><b style={{ width: pct + '%' }} /><em>{hud.fever ? '∞' : reloading ? '' : hud.shells}</em></span>;
  } else {
    const filled = i => hud.fever || (reloading ? i < Math.floor(hud.reloading * max + 0.0001) : i < hud.shells);
    ammo = <span className="ss">{Array.from({ length: max }, (_, i) => (w === 'knife'
      ? <span key={i} className={'kn' + (filled(i) ? ' on' : '')} />
      : <Shell key={i} on={filled(i)} skin={SHELL_SKINS[hud.shellSkin]} />))}</span>;
  }
  const inner = (
    <>
      {many && <WeaponIcon w={w} />}
      <span className="lab" style={reloading ? { color: 'var(--soft)' } : null}>{label}</span>
      {ammo}
      {hud.suggest && <span className="wp-hint">TAP: {WEAPON_LABEL[hud.suggest]}</span>}
    </>
  );
  if (!many) return <div className="shells" aria-label={reloading ? 'Reloading' : `${hud.shells} of ${max} ${WEAPON_LABEL[w].toLowerCase()}`}>{inner}</div>;
  return (
    <button className={'shells wpn' + (hud.suggest ? ' nudge' : '')} onClick={onWeapon}
      aria-label={`Weapon: ${WEAPON_LABEL[w]}, ${reloading ? 'reloading' : hud.shells + ' of ' + max}. Tap to switch.`}>
      {inner}
    </button>
  );
}

export function BottomTray({ hud, onWeapon }) {
  const low = hud.respect <= 30;
  return (
    <div className="tray">
      <div className="tin">
        <div className="row">
          <WeaponSlot hud={hud} onWeapon={onWeapon} />
          <div className="rl" role="meter" aria-label="Respect" aria-valuemin={0} aria-valuemax={100} aria-valuenow={hud.respect}>
            <span className={'lab' + (low ? ' warn' : '')}>RESPECT {hud.respect}%</span>
            <i style={low ? { borderColor: '#FF4D4D' } : null}><b style={{ width: Math.max(0, Math.min(100, hud.respect)) + '%', background: low ? '#FF4D4D' : '#FFC83D' }} /></i>
          </div>
        </div>
        <div className="row">
          <span className="lab">{hud.boss ? hud.boss.name : 'FLOCK'}</span>
          {hud.boss
            ? <div className="bossbar"><b style={{ width: hud.boss.pct + '%' }} /></div>
            : <div className="track">{hud.track.map((t, i) => <span key={i}>{gooseIcon(TRACK[t][0], TRACK[t][1])}</span>)}</div>}
        </div>
      </div>
    </div>
  );
}

function Shell({ on, skin }) {
  return (
    <svg width="14" height="28" viewBox="0 0 14 28" aria-hidden="true">
      <path d="M1 10 C1 3 13 3 13 10 V26 H1 Z" fill={on ? (skin ? skin.body : '#FFC83D') : '#3B3360'} stroke="#1A1633" strokeWidth="1.5" />
      <rect x="1" y="21" width="12" height="5" fill={on ? (skin ? skin.cap : '#C9971E') : '#2E2763'} />
    </svg>
  );
}

export function TitleScreen({ save, account, announcement, onPlay, onGuide, onMusic, onAccount, onLeaderboard, onShop, onFrenzy, frenzyOwned }) {
  let ri = 0;
  RANKS.forEach((r, k) => { if (save.life >= r.min) ri = k; });
  const nx = RANKS[ri + 1];
  return (
    <section className="scr title">
      <div className="tt">
        <div className="badge">
          <i><svg width="18" height="18" viewBox="0 0 24 24" fill="#1A1633" aria-hidden="true"><path d="M3 18h18l-2-10-5 4-2-7-2 7-5-4z" /></svg></i>
          <div><div className="k">RANK</div><div className="disp" style={{ fontSize: 13, color: 'var(--gold)', lineHeight: 1.1 }}>{RANKS[ri].name.toUpperCase()}</div></div>
        </div>
        <button className="ib" onClick={onMusic} aria-label={save.music ? 'Mute the beat' : 'Play the beat'} aria-pressed={save.music}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9h4l5-4v14l-5-4H4z" />
            {save.music ? <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" /> : <path d="M16 9l5 6M21 9l-5 6" />}
          </svg>
        </button>
      </div>
      <div className="logo">
        <h1>GANGTA<br />GEESE</h1>
        <svg width="230" height="22" viewBox="0 0 230 22" aria-hidden="true" style={{ transform: 'rotate(-4deg)' }}>
          <path d="M6 14 C60 4 150 2 224 10" stroke="#FF4FA3" strokeWidth="8" fill="none" strokeLinecap="round" />
        </svg>
        <p>My block, my pond. Lead your shots.</p>
        {announcement ? <div className="announce" role="status">{announcement}</div> : null}
      </div>
      <svg className="hero" role="img" aria-label="A smug goose in a red hoodie, snapback, shades and gold chain" viewBox="20 0 200 262">
        <path d="M30 262 C30 192 70 162 110 162 C150 162 190 192 190 262Z" fill="#D7262B" stroke="#1A1633" strokeWidth="5" />
        <path d="M62 196 C70 166 150 166 158 196" stroke="#A81C22" strokeWidth="14" fill="none" strokeLinecap="round" />
        <path d="M110 176 C106 150 104 124 106 100" stroke="#1A1633" strokeWidth="44" fill="none" strokeLinecap="round" />
        <path d="M110 176 C106 150 104 124 106 100" stroke="#F4F1E8" strokeWidth="34" fill="none" strokeLinecap="round" />
        <path d="M76 180 Q110 226 146 180" stroke="#FFC83D" strokeWidth="9" fill="none" strokeDasharray="2 9" strokeLinecap="round" />
        <circle cx="110" cy="214" r="15" fill="#FFC83D" stroke="#1A1633" strokeWidth="3" />
        <text x="110" y="221" textAnchor="middle" fontFamily="Bungee, Impact, sans-serif" fontSize="20" fill="#1A1633">$</text>
        <path d="M176 206 C196 180 206 150 198 116" stroke="#1A1633" strokeWidth="30" fill="none" strokeLinecap="round" />
        <path d="M176 206 C196 180 206 150 198 116" stroke="#D7262B" strokeWidth="20" fill="none" strokeLinecap="round" />
        <path d="M196 112 L182 92" stroke="#1A1633" strokeWidth="14" strokeLinecap="round" />
        <path d="M196 112 L182 92" stroke="#F4F1E8" strokeWidth="7" strokeLinecap="round" />
        <circle cx="108" cy="80" r="42" fill="#F4F1E8" stroke="#1A1633" strokeWidth="5" />
        <path d="M126 104 L174 112 L130 132 Z" fill="#C7531A" stroke="#1A1633" strokeWidth="4" strokeLinejoin="round" />
        <path d="M120 84 L184 94 L126 108 Z" fill="#FF8A2A" stroke="#1A1633" strokeWidth="4" strokeLinejoin="round" />
        <path d="M132 112 L160 114 L136 124 Z" fill="#B3261E" />
        <rect x="76" y="64" width="30" height="17" rx="6" fill="#1A1633" /><rect x="112" y="62" width="34" height="17" rx="6" fill="#1A1633" />
        <path d="M104 70 h10" stroke="#1A1633" strokeWidth="4" />
        <path d="M68 56 C68 24 150 18 152 54 Z" fill="#1A1633" /><path d="M72 50 L34 44 L40 58 Z" fill="#1A1633" />
        <circle cx="110" cy="38" r="5" fill="#FFC83D" />
      </svg>
      <div className="tb">
        <button className="btn" onClick={onPlay}>TAP TO PATROL</button>
        <div className="g2">
          <div className="box" style={{ background: 'rgba(26,22,51,.94)' }}><div className="k">HIGH SCORE</div><div className="v" style={{ color: 'var(--gold)' }}>{fmt(save.high)}</div></div>
          <button className="tile" onClick={onGuide}>
            <span><span className="k" style={{ display: 'block' }}>KNOW YOUR</span><span className="disp" style={{ fontSize: 18, color: 'var(--pink)' }}>FLOCK</span></span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
        {account?.online && (
          <div className="g2">
            <button className="tile" onClick={onLeaderboard}>
              <span><span className="k" style={{ display: 'block' }}>TOP SCORES</span><span className="disp" style={{ fontSize: 16, color: 'var(--gold)' }}>LEADERBOARD</span></span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 20V10M12 20V4M18 20v-7" /></svg>
            </button>
            <button className="tile" onClick={onAccount}>
              <span style={{ minWidth: 0 }}><span className="k" style={{ display: 'block' }}>{account.signedIn ? 'SIGNED IN' : 'SAVE PROGRESS'}</span><span className="disp clip" style={{ fontSize: 16, color: 'var(--ink)' }}>{account.signedIn ? (account.name || 'ACCOUNT') : 'LOG IN'}</span></span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></svg>
            </button>
          </div>
        )}
        {account?.online && (
          <div className={frenzyOwned ? 'g2' : ''}>
            <button className="tile shop-tile" onClick={onShop}>
              <span><span className="k" style={{ display: 'block' }}>SKINS · ARENAS · FLEX</span><span className="disp" style={{ fontSize: 16, color: 'var(--pink)' }}>BLOCK SHOP</span></span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9h16l-1.5 11h-13z M8 9V7a4 4 0 0 1 8 0v2" /></svg>
            </button>
            {frenzyOwned && (
              <button className="tile" onClick={onFrenzy}>
                <span><span className="k" style={{ display: 'block' }}>PRACTICE</span><span className="disp" style={{ fontSize: 16, color: 'var(--gold)' }}>FRENZY</span></span>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2 L4 14 h7 l-2 8 9-12 h-7z" /></svg>
              </button>
            )}
          </div>
        )}
        <div className="box" style={{ background: 'rgba(26,22,51,.94)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="row" style={{ fontSize: 12, fontWeight: 700 }}>
            <span>{nx ? <>Next rank: <span style={{ color: 'var(--gold)' }}>{nx.name.toUpperCase()}</span></> : 'Top rank reached'}</span>
            <span>{nx ? `${fmt(save.life)} / ${fmt(nx.min)}` : fmt(save.life)}</span>
          </div>
          <div className="bar"><b style={{ width: (nx ? Math.min(100, (save.life - RANKS[ri].min) / (nx.min - RANKS[ri].min) * 100) : 100) + '%' }} /></div>
        </div>
      </div>
      <Credit />
    </section>
  );
}

// point values come from the live settings, so the guide always matches the game
const GUIDE = () => {
  const p = cfg().points;
  return [
    ['hustler', 'Sidewalk Hustler', 'Brake-hops, 90-degree jukes, smoke-puff fakes.', fmt(p.hustler)],
    ['speedster', 'Tracksuit Speedster', 'Serpentine dash with barrel rolls. Untouchable mid-roll. Shows up from round 2.', fmt(p.speedster)],
    ['armored', 'Armored Mallard', 'Tap 1 shatters the armor. Tap 2 before it dives away. From round 4.', fmt(p.armored)],
    ['enforcer', 'Shades Enforcer', 'Deflects head-on shots while dashing. Hit from behind or double-tap to stagger. From round 6.', fmt(p.enforcer)],
    ['armored', 'The Bruiser', 'Bounty rounds (every 3rd). Giant armored goose crossing the sky. 3 hits before he escapes.', fmt(p.bruiser)],
    ['hustler', 'The Yo Mama Heckler', `From round ${cfg().hecklerFromLevel}, when he pops out with a yo mama joke he gets a red target. Hit his head before he ducks. Times your multiplier.`, fmt(p.heckler) + '+'],
    ['boss', 'Swan Don, Officer Gravy & Mama Crumbs', 'Stage bosses every 5th round. Break shades, then chain, then jacket. Skip the crumb bombs.', fmt(p.boss)],
  ];
};

function guideIcon(k) {
  const c = k === 'boss' ? { body: '#6B2FA0', wing: '#6B2FA0', neck: '#F4F1E8', head: '#F4F1E8' } : TYPES[k];
  return (
    <svg width="58" height="46" viewBox="-6 -20 148 90" aria-hidden="true">
      <path d="M40 34 C34 4 16 -10 2 -8 C18 8 26 26 34 40Z" fill={c.wing} stroke="#1A1633" strokeWidth="4" />
      <ellipse cx="52" cy="44" rx="34" ry="15" fill={k === 'armored' ? '#C9D0DA' : c.body} stroke="#1A1633" strokeWidth="4" />
      <path d="M80 40 Q94 30 104 22" stroke="#1A1633" strokeWidth="14" fill="none" strokeLinecap="round" />
      <path d="M80 40 Q94 30 104 22" stroke={k === 'hustler' ? '#1A1633' : c.neck} strokeWidth="8" fill="none" strokeLinecap="round" />
      <circle cx="108" cy="19" r="11" fill={c.head} stroke="#1A1633" strokeWidth="3" />
      <path d="M116 16 L134 21 L116 26Z" fill="#FF8A2A" stroke="#1A1633" strokeWidth="3" />
      {k === 'speedster' && <path d="M100 9 L127 7 L129 12 L100 13 Z" fill="#2E2763" stroke="#1A1633" strokeWidth="2" />}
      {k === 'enforcer' && <rect x="100" y="10" width="19" height="8" rx="3" fill="#111" stroke="#FFC83D" strokeWidth="1.5" />}
      {k === 'hustler' && <path d="M97 13 C99 1 117 1 118 11Z M100 9 L86 8 L89 13 Z" fill="#1A1633" />}
      {k === 'armored' && <path d="M94 12 L98 0 L118 0 L122 12 Z" fill="#6B7A3A" stroke="#1A1633" strokeWidth="2" />}
      {k === 'boss' && <path d="M96 8 L98 -6 L104 2 L109 -9 L114 2 L120 -6 L121 8 Z" fill="#FFC83D" stroke="#1A1633" strokeWidth="2" />}
      <path d="M46 40 C44 6 70 -14 88 -12 C76 8 66 28 60 44Z" fill={c.wing} stroke="#1A1633" strokeWidth="4" />
    </svg>
  );
}

export function GuideScreen({ onClose }) {
  return (
    <section className="scr dim">
      <div className="card">
        <h2 className="disp" style={{ fontSize: 26, color: 'var(--gold)' }}>FLOCK GUIDE</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {GUIDE().map(([k, n, d, p]) => (
            <div className="en" key={n}>{guideIcon(k)}<div><b>{n}</b><span>{d}</span></div><em>{p}</em></div>
          ))}
        </div>
        <div className="disp" style={{ fontSize: 13, color: 'var(--pink)' }}>WEAPONS · TAP THE WEAPON SLOT TO SWITCH</div>
        <div className="pw">
          <div><b>CRUMB SHOTGUN</b>3 shells, wide shot. Every level.</div>
          <div><b>TOMMY GUN</b>From level 6. Hold to spray. Best on Swarm levels. Hits don't build your multiplier, misses are free. Hold too long and the geese scatter.</div>
          <div><b>BUTTER KNIFE</b>From level 11. Thrown through every goose in its path. Best on Conga Line levels. Geese that see it coming dodge once.</div>
        </div>
        <div className="disp" style={{ fontSize: 13, color: 'var(--pink)' }}>POWER-UPS · WINGED GOLDEN CRUMBS</div>
        <div className="pw">
          <div><b>SCATTER BLAST</b>Wide blast, 3s</div>
          <div><b>SLOW-MO FREEZE</b>Slow targets, 4s</div>
          <div><b>SHELL FEVER</b>Unlimited shells, 2x points, 5s</div>
        </div>
        <div className="box" style={{ fontSize: 13, lineHeight: 1.45 }}>
          3 crumb shells. A hit refunds one; a whiff costs <b style={{ color: '#FF4D4D' }}>-{fmt(cfg().whiffPenalty)} pts</b> and {cfg().respectWhiff}% Respect.
          Every goose that escapes costs {cfg().respectEscape}% more. Clearing a round wins back {cfg().respectClear}%. At <b style={{ color: '#FF4D4D' }}>0%</b> the run is over.
          Hit 6 of 10 to clear early rounds, 7 from round 5 and 8 from round 9; all 10 is Block Domination (+1,000).
          Streaks build your multiplier: 2x at a 2-hit streak, up to a <b style={{ color: 'var(--gold)' }}>{cfg().maxMultiplier}x</b> payday.
          Watch for <b style={{ color: 'var(--pink)' }}>Flock Rush</b> rounds: faster geese, no breathers.
          From level 14, <b style={{ color: 'var(--pink)' }}>Bat Cave</b> levels drop bats on your lens. Shots that land on a bat just shoo it off, so aim around them. Every goose pays 1.5x.
          4 stages, 20 rounds.
        </div>
        <button className="btn" onClick={onClose}>GOT IT</button>
      </div>
      <Credit />
    </section>
  );
}

export function PauseScreen({ music, stats, onResume, onMusic, onQuit }) {
  const nx = RANKS[stats.rankIdx + 1];
  const prog = nx ? Math.min(100, (stats.life - RANKS[stats.rankIdx].min) / (nx.min - RANKS[stats.rankIdx].min) * 100) : 100;
  return (
    <section className="scr dim">
      <div className="card" style={{ textAlign: 'center' }}>
        <h2 className="disp" style={{ fontSize: 34, color: 'var(--gold)' }}>INTERMISSION</h2>
        <svg width="72" height="60" viewBox="-6 -20 148 90" aria-hidden="true" style={{ transform: 'rotate(-6deg)' }}>
          <path d="M40 34 C34 4 16 -10 2 -8 C18 8 26 26 34 40Z" fill="#F4F1E8" stroke="#1A1633" strokeWidth="4" />
          <ellipse cx="52" cy="44" rx="34" ry="15" fill="#F4F1E8" stroke="#1A1633" strokeWidth="4" />
          <path d="M80 40 Q94 30 104 22" stroke="#1A1633" strokeWidth="14" fill="none" strokeLinecap="round" />
          <path d="M80 40 Q94 30 104 22" stroke="#F4F1E8" strokeWidth="8" fill="none" strokeLinecap="round" />
          <circle cx="108" cy="19" r="11" fill="#F4F1E8" stroke="#1A1633" strokeWidth="3" />
          <path d="M116 16 L134 21 L116 26Z" fill="#FF8A2A" stroke="#1A1633" strokeWidth="3" />
          <rect x="100" y="10" width="19" height="8" rx="3" fill="#111" stroke="#FFC83D" strokeWidth="1.5" />
          <path d="M46 40 C44 6 70 -14 88 -12 C76 8 66 28 60 44Z" fill="#F4F1E8" stroke="#1A1633" strokeWidth="4" />
        </svg>
        <div className="quip">{stats.quip}</div>
        <div className="g2" style={{ margin: '10px 0' }}>
          <div className="box"><div className="k">SCORE</div><div className="v" style={{ color: 'var(--gold)' }}>{fmt(stats.score)}</div></div>
          <div className="box"><div className="k">STREAK</div><div className="v">{stats.mult}x</div></div>
          <div className="box"><div className="k">RESPECT</div><div className="v">{stats.respect}%</div></div>
        </div>
        {nx && (
          <div className="box" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
            <div className="row" style={{ fontSize: 12, fontWeight: 700 }}>
              <span>Only <span style={{ color: 'var(--gold)' }}>{fmt(Math.max(0, nx.min - stats.life))} pts</span> from {nx.name.toUpperCase()}</span>
              <span>{fmt(stats.life)} / {fmt(nx.min)}</span>
            </div>
            <div className="bar"><b style={{ width: prog + '%' }} /></div>
          </div>
        )}
        <button className="btn" onClick={onResume}>RESUME PATROL</button>
        <button className="btn alt" onClick={onMusic}>SOUND: {music ? 'ON' : 'OFF'}</button>
        <button className="btn alt" onClick={onQuit}>QUIT TO BLOCK</button>
      </div>
      <Credit />
    </section>
  );
}

export function SummaryScreen({ s, onNext, onHome }) {
  const nx = s.nextRank;
  return (
    <section className="scr dim">
      <div className="card">
        <div style={{ textAlign: 'center' }}>
          <div className="disp" style={{ fontSize: 13, color: 'var(--pink)' }}>{s.bossRound ? 'BOSS WAVE · ' + (s.stage || 'ROUND ' + s.round) : (s.stage ? s.stage + ' · ROUND ' + s.round : 'ROUND ' + s.round)}</div>
          <h2 className="disp" style={{ fontSize: 34, color: 'var(--gold)', textShadow: '3px 3px 0 var(--purple)', lineHeight: 1 }}>{s.head}</h2>
        </div>
        {!s.bossRound && (
          <div className="box">
            <div className="row" style={{ marginBottom: 6 }}>
              <span className="lab">FLOCK</span>
              <span style={{ fontSize: 13, fontWeight: 700 }}>
                <span className="disp" style={{ fontSize: 18, color: '#3DDC6B' }}>{s.hits}</span> / 10 knocked out · needed {s.needed}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              {s.track.map((t, i) => <span key={i}>{gooseIcon(TRACK[t][0], TRACK[t][1])}</span>)}
            </div>
          </div>
        )}
        <table className="t">
          <thead><tr><th style={{ width: '56%' }}>EVENT</th><th style={{ width: '16%' }}>COUNT</th><th style={{ width: '28%' }}>POINTS</th></tr></thead>
          <tbody>
            {s.rows.map((r, i) => <tr key={i}><th scope="row">{r[0]}</th><td>{r[1]}</td><td><b>{fmt(r[2])}</b></td></tr>)}
          </tbody>
          <tfoot><tr><th scope="row">ROUND TOTAL</th><td> </td><td>{fmt(s.total)}</td></tr></tfoot>
        </table>
        <div className="box" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="row" style={{ fontSize: 12, fontWeight: 700 }}>
            <span>Respect</span>
            <span style={{ color: s.respect <= 30 ? '#FF4D4D' : 'var(--ink)' }}>{s.respect}%</span>
          </div>
          <div className="row" style={{ fontSize: 12, fontWeight: 700 }}>
            <span>{nx ? <>Next rank: <span style={{ color: 'var(--gold)' }}>{nx.name.toUpperCase()}</span></> : 'Top rank reached'}</span>
            <span>{nx ? `${fmt(s.life)} / ${fmt(nx.min)}` : fmt(s.life)}</span>
          </div>
          <div className="bar"><b style={{ width: (nx ? Math.min(100, (s.life - RANKS[s.rankIdx].min) / (nx.min - RANKS[s.rankIdx].min) * 100) : 100) + '%' }} /></div>
          <div style={{ fontSize: 12, color: s.rankUp ? 'var(--gold)' : 'var(--soft)' }}>
            {s.rankUp ? `RANK UP: ${s.perk}. Unlocked: ${s.perkText}.` : nx ? 'Unlocks: ' + nx.perk : 'Everything unlocked.'}
          </div>
        </div>
        {s.stageDone && s.stageNext && (
          <div className="box" style={{ border: '2px solid var(--gold)', fontSize: 13, fontWeight: 700 }}>
            STAGE CLEARED · {s.stage} is yours. Next block: {s.stageNext.name} — {s.stageNext.tag}. Faster flock, heavier muscle.
          </div>
        )}
        {s.bossNext && (
          <div className="box" style={{ border: '2px solid var(--pink)', fontSize: 13, fontWeight: 700 }}>
            BOSS NEXT · {s.bossNext.name} rolls up in round {s.round + 1}. Shades, then chain, then jacket. Skip the crumb bombs.
          </div>
        )}
        <div className="duo">
          <button className="btn alt" onClick={onHome}>HOME</button>
          <button className="btn" onClick={onNext}>NEXT ROUND</button>
        </div>
      </div>
      <Credit />
    </section>
  );
}

export function OverScreen({ o, post, online, onLogin, onLeaderboard, onReplay, onHome, extras }) {
  const ri = o.rankIdx;
  return (
    <section className="scr dim">
      <div className="card">
        <div className="quip">{o.quip}</div>
        {o.nudge && <div className="quip" style={{ borderColor: 'var(--gold)', color: 'var(--gold)' }}>{o.nudge}</div>}
        <div style={{ textAlign: 'center' }}>
          <h2 className="disp" style={{ fontSize: 40, color: 'var(--pink)', textShadow: '3px 3px 0 var(--purple)', lineHeight: 1 }}>GAME OVER</h2>
          <div style={{ fontSize: 14, color: 'var(--soft)', marginTop: 4 }}>{o.why}</div>
        </div>
        <div className="g2">
          <div className="box"><div className="k">FINAL SCORE</div><div className="v" style={{ color: 'var(--gold)' }}>{fmt(o.score)}</div></div>
          <div className="box"><div className="k">{o.newHigh ? 'NEW HIGH SCORE' : 'HIGH SCORE'}</div><div className="v">{fmt(o.high)}</div></div>
        </div>
        <div className="box">
          <div className="disp" style={{ fontSize: 13, color: 'var(--gold)', marginBottom: 6 }}>
            RANK LADDER · <span style={{ color: 'var(--ink)' }}>{fmt(o.life)} lifetime</span>
          </div>
          <div className="lad">
            {RANKS.map((r, i) => (
              <div key={i} className={`${i <= ri ? 'got' : 'lock'}${i === ri ? ' cur' : ''}`}>
                <i /><span style={{ flex: 1 }}><b>{r.name}</b><span>{r.perk}</span></span><em>{fmt(r.min)}{i === 4 ? '+' : ''}</em>
              </div>
            ))}
          </div>
        </div>
        {extras}
        {post && (
          <div className={'msg ' + (post.state === 'error' ? 'err' : post.state === 'ok' ? 'ok' : 'info')} role="status">
            {post.text}
            {post.state === 'guest' && <button className="link" onClick={onLogin}>Log in</button>}
            {post.state === 'ok' && <button className="link" onClick={onLeaderboard}>See the board</button>}
          </div>
        )}
        {online && !post && <button className="btn alt" onClick={onLeaderboard}>LEADERBOARD</button>}
        <div className="duo">
          <button className="btn alt" onClick={onHome}>HOME</button>
          <button className="btn" onClick={onReplay}>RUN IT BACK</button>
        </div>
      </div>
      <Credit />
    </section>
  );
}
