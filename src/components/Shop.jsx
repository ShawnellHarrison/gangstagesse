import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt } from '../game/save.js';
import { Credit } from './Credit.jsx';
import { createCrosshair, drawCrosshair } from '../game/crosshair.js';
import { THEMES } from '../game/scene.js';
import { SLOT_OF, SHELL_SKINS, FX_COLORS } from '../game/cosmetics.js';
import { spendBucks, startCheckout, openDailyCrate, openBillingPortal, sendShoutout, buyExtraCrate } from '../lib/cloud.js';
import { adsAvailable, showRewarded } from '../lib/ads.js';

const TABS = [
  ['featured', 'HOT'], ['coins', 'CRUMBS'], ['crosshair', 'AIM'], ['fx', 'FX'], ['shell', 'SHELLS'],
  ['arena', 'ARENAS'], ['voice', 'VOICE'], ['flair', 'FLAIR'],
];
const ARENA_THEME = { arena_neon: 'neon', arena_rain: 'rain', arena_rooftop: 'rooftop' };
export const usd = c => '$' + (c / 100).toFixed(2);

function XhPreview({ sku }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current; if (!c) return undefined;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = 64 * dpr; c.height = 64 * dpr;
    const ctx = c.getContext('2d');
    const st = createCrosshair(sku); st.x = 32; st.y = 32; st.visible = true;
    let raf = 0; const t0 = performance.now();
    const tick = t => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, 64, 64);
      try { drawCrosshair(ctx, st, (t - t0) / 1000); } catch { /* preview only */ }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sku]);
  return <canvas ref={ref} style={{ width: 64, height: 64 }} aria-hidden="true" />;
}

function Icon({ item }) {
  const { sku, kind } = item;
  if (kind === 'crosshair' && sku !== 'bundle_xh') return <XhPreview sku={sku} />;
  if (kind === 'shell') {
    const s = SHELL_SKINS[sku];
    return (
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        {[14, 27, 40].map(x => (
          <g key={x}><path d={`M${x} 26 C${x} 16 ${x + 12} 16 ${x + 12} 26 V50 H${x} Z`} fill={s.body} stroke="#1A1633" strokeWidth="2" />
            <rect x={x} y="44" width="12" height="6" fill={s.cap} /></g>
        ))}
      </svg>
    );
  }
  if (kind === 'fx') {
    const cols = FX_COLORS[sku] || ['#FFC83D'];
    return (
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => {
          const a = i / 12 * Math.PI * 2, r = 12 + (i % 3) * 7;
          const x = 32 + Math.cos(a) * r, y = 32 + Math.sin(a) * r;
          return sku === 'fx_bills'
            ? <rect key={i} x={x - 6} y={y - 3} width="12" height="6" fill={cols[i % cols.length]} stroke="#1F5E24" strokeWidth="1" transform={`rotate(${i * 30} ${x} ${y})`} />
            : sku === 'fx_paint'
              ? <circle key={i} cx={x} cy={y} r={3 + (i % 3) * 2} fill={cols[i % cols.length]} />
              : <rect key={i} x={x - 3} y={y - 1.5} width="6" height="3" fill={cols[i % cols.length]} transform={`rotate(${i * 40} ${x} ${y})`} />;
        })}
      </svg>
    );
  }
  if (kind === 'arena') {
    const th = THEMES[ARENA_THEME[sku]] || THEMES.dusk;
    return (
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true" style={{ borderRadius: 12 }}>
        {th.sky.map((c, i) => <rect key={i} x="0" y={i * 8} width="64" height="9" fill={c} />)}
        <circle cx="46" cy="30" r="7" fill={th.sun} />
        {[0, 12, 22, 36, 48].map((x, i) => <rect key={i} x={x} y={28 + (i % 3) * 4} width="12" height="14" fill={th.city} />)}
        <rect x="0" y="40" width="64" height="8" fill={th.wall} />
        <rect x="0" y="48" width="64" height="16" fill={th.pond} />
        {sku === 'arena_rain' && [6, 18, 30, 42, 54].map(x => <path key={x} d={`M${x} 4 l-3 12`} stroke="#C8D6FF" strokeWidth="1.5" />)}
      </svg>
    );
  }
  const glyph = {
    voice: <path d="M14 26h10l12-10v32L24 38H14z M42 24a10 10 0 0 1 0 16 M47 18a18 18 0 0 1 0 28" fill="none" stroke="#7FD3E8" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />,
    flair: sku === 'flair_flame'
      ? <path d="M32 8 C40 20 50 26 46 42 C44 52 36 56 32 56 C24 56 16 50 18 38 C20 30 26 28 26 20 C30 24 32 28 32 30 C34 24 34 16 32 8Z" fill="#FF6A1F" stroke="#1A1633" strokeWidth="3" />
      : <path d="M10 44 L14 18 L24 30 L32 12 L40 30 L50 18 L54 44 Z" fill={sku === 'flair_founder' ? '#B48CFF' : '#FFC83D'} stroke="#1A1633" strokeWidth="3" strokeLinejoin="round" />,
    mode: <path d="M36 6 L14 36 H30 L26 58 L50 26 H34 Z" fill="#FF6FB5" stroke="#1A1633" strokeWidth="3" strokeLinejoin="round" />,
    perk: <g><circle cx="32" cy="32" r="20" fill="none" stroke="#FF4D4D" strokeWidth="5" /><path d="M18 18 L46 46" stroke="#FF4D4D" strokeWidth="5" /><text x="32" y="38" textAnchor="middle" fontFamily="Bungee, Impact" fontSize="14" fill="#F4F1E8">AD</text></g>,
    pass: <path d="M32 6 L39 24 L58 24 L43 36 L49 56 L32 44 L15 56 L21 36 L6 24 L25 24 Z" fill="#B48CFF" stroke="#1A1633" strokeWidth="3" strokeLinejoin="round" />,
    coins: <g>{[[22, 44], [42, 44], [32, 28]].map(([x, y], i) => <g key={i}><ellipse cx={x} cy={y} rx="13" ry="10" fill="#FFD24A" stroke="#1A1633" strokeWidth="3" /><path d={`M${x - 6} ${y - 2} q6 -5 12 0`} stroke="#B8860B" strokeWidth="2.5" fill="none" /></g>)}</g>,
    pack: <g><rect x="10" y="22" width="44" height="32" rx="4" fill="#FF6FB5" stroke="#1A1633" strokeWidth="3" /><rect x="28" y="22" width="8" height="32" fill="#FFC83D" /><path d="M32 22 C20 8 12 18 32 22 C52 18 44 8 32 22Z" fill="#FFC83D" stroke="#1A1633" strokeWidth="2.5" /></g>,
    crosshair: <g><circle cx="32" cy="32" r="18" fill="none" stroke="#FFC83D" strokeWidth="4" /><path d="M32 6v14M32 44v14M6 32h14M44 32h14" stroke="#FFC83D" strokeWidth="4" strokeLinecap="round" /></g>,
  }[kind];
  return <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">{glyph}</svg>;
}

function ItemCard({ item, owns, equipped, signedIn, busy, onBuy, onBucks, onEquip, catalog }) {
  const slot = SLOT_OF[item.sku];
  const unlocks = item.grants?.length ? item.grants : [item.sku];
  const owned = item.grant_days || item.mode === 'subscription' ? false : unlocks.every(owns);
  const isOn = slot && equipped[slot] === item.sku;
  const contents = item.grants?.length && item.kind !== 'pass'
    ? item.grants.map(g => catalog.find(c => c.sku === g)?.name || (g === 'adfree' ? 'Remove Ads' : g)).join(' + ')
    : null;
  return (
    <li className={'shop-item' + (item.kind === 'pack' ? ' hot' : '')}>
      <div className="si-ic"><Icon item={item} /></div>
      <div className="si-tx">
        <b>{item.name}</b>
        <span>{contents || item.description}</span>
      </div>
      <div className="si-act">
        {owned ? (
          slot ? (
            <button className={'sbtn' + (isOn ? ' on' : '')} disabled={busy} onClick={() => onEquip(slot, isOn ? null : item.sku)} aria-pressed={isOn}>
              {isOn ? 'EQUIPPED' : 'EQUIP'}
            </button>
          ) : <span className="own">OWNED</span>
        ) : (
          <>
            {item.usd_cents != null && (
              <button className="sbtn buy" disabled={busy} onClick={() => onBuy(item)}>
                {usd(item.usd_cents)}{item.mode === 'subscription' ? '/mo' : ''}
              </button>
            )}
            {item.bucks != null && (
              <button className="sbtn bb" disabled={busy || !signedIn} onClick={() => onBucks(item)} title={signedIn ? '' : 'Log in to spend Bread Bucks'}>
                {fmt(item.bucks)} BB
              </button>
            )}
          </>
        )}
      </div>
    </li>
  );
}

export function ShopScreen({ catalog, store, session, notice, onClose, onLogin, onStore, onEquip, loading, initialTab, onShoutout }) {
  const [tab, setTab] = useState(initialTab || 'featured');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(notice || null);
  useEffect(() => { if (notice) setMsg(notice); }, [notice]);

  const signedIn = !!session;
  const owned = useMemo(() => new Set(store?.owned || []), [store]);
  const owns = s => owned.has(s);
  const equipped = store?.equipped || {};
  const founderUntil = store?.founder_until ? new Date(store.founder_until) : null;
  const founder = founderUntil && founderUntil > new Date();

  const list = useMemo(() => {
    if (tab === 'featured') return catalog.filter(i => ['pack', 'pass', 'perk', 'mode'].includes(i.kind) || i.sku === 'bundle_xh');
    return catalog.filter(i => i.kind === tab && (i.usd_cents != null || i.bucks != null || owned.has(i.sku)));
  }, [catalog, tab, owned]);

  const act = async (fn, ok) => {
    setBusy(true); setMsg(null);
    try {
      const r = await fn();
      if (r?.error) setMsg({ type: 'err', text: r.error });
      else if (ok) setMsg({ type: 'ok', text: typeof ok === 'function' ? ok(r?.data) : ok });
      return r;
    } finally { setBusy(false); }
  };

  const buy = async item => {
    if (!signedIn) { onLogin(); return; }
    const r = await act(() => startCheckout(item.sku));
    if (r?.data?.url) { setMsg({ type: 'info', text: 'Opening secure checkout…' }); window.location.assign(r.data.url); }
  };
  const bucks = async item => {
    const r = await act(() => spendBucks(item.sku), `${item.name} unlocked!`);
    if (r?.data) { onStore(r.data); const slot = SLOT_OF[item.sku]; if (slot) onEquip(slot, item.sku); }
  };
  const crate = async () => {
    if (!signedIn) { onLogin(); return; }
    let watched = false;
    if (!founder) {
      if (!adsAvailable()) { setMsg({ type: 'err', text: 'Ads aren’t set up yet. Founders open crates for free.' }); return; }
      setBusy(true); setMsg({ type: 'info', text: 'Ad playing…' });
      watched = await showRewarded('daily_crate');
      setBusy(false);
      if (!watched) { setMsg({ type: 'err', text: 'Watch the whole ad to open the crate.' }); return; }
    }
    const r = await act(() => openDailyCrate(watched), d => d?.prize
      ? `Crate opened: ${catalog.find(c => c.sku === d.prize)?.name || d.prize}!`
      : `Crate opened: +${d?.bucks_awarded || 0} Bread Bucks!`);
    if (r?.data?.store) onStore(r.data.store);
  };
  const shout = async () => {
    if (!signedIn) { onLogin(); return; }
    const r = await act(() => sendShoutout(), 'Shoutout sent! Your name is flying across every game right now.');
    if (r?.data) { onStore({ ...store, crumbs: r.data.crumbs }); onShoutout && onShoutout(r.data); }
  };
  const extraCrate = async () => {
    if (!signedIn) { onLogin(); return; }
    const r = await act(() => buyExtraCrate(), d => d?.prize
      ? `Crate opened: ${catalog.find(c => c.sku === d.prize)?.name || d.prize}!`
      : `Crate opened: +${d?.bucks_awarded || 0} Bread Bucks!`);
    if (r?.data?.store) onStore(r.data.store);
  };
  const portal = async () => {
    const r = await act(() => openBillingPortal());
    if (r?.data?.url) window.location.assign(r.data.url);
  };

  return (
    <section className="scr dim shop" aria-label="Block Shop">
      <div className="card wide">
        <div className="shop-head">
          <div>
            <h2 className="disp" style={{ fontSize: 28, color: 'var(--gold)', lineHeight: 1 }}>BLOCK SHOP</h2>
            <div className="k">Looks and sound only. No pay-to-win.</div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <div className="bb-bal gc-bal" aria-label="Golden Crumbs balance">
              <span className="k">GOLDEN CRUMBS</span>
              <span className="disp">{signedIn ? fmt(store?.crumbs || 0) : '—'}</span>
            </div>
            <div className="bb-bal" aria-label="Bread Bucks balance">
              <span className="k">BREAD BUCKS</span>
              <span className="disp">{signedIn ? fmt(store?.bucks || 0) : '—'}</span>
            </div>
          </div>
        </div>

        {!signedIn && (
          <div className="msg info">Log in to buy items and earn Bread Bucks.<button className="link" onClick={onLogin}>Log in</button></div>
        )}
        {signedIn && (
          <div className="shop-row">
            <button className="sbtn crate" disabled={busy || !store?.crate_ready} onClick={crate}>
              {store?.crate_ready ? (founder ? 'OPEN DAILY CRATE (FREE)' : 'DAILY CRATE · WATCH AD') : 'CRATE OPENED · BACK TOMORROW'}
            </button>
            {founder && <span className="founder-tag">FOUNDER · until {founderUntil.toLocaleDateString()}</span>}
            {store?.subscription && <button className="link" onClick={portal} disabled={busy}>Manage Founder Pass</button>}
          </div>
        )}

        <div className="tabs shop-tabs" role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>
          ))}
        </div>

        {msg && <div className={'msg ' + msg.type} role={msg.type === 'err' ? 'alert' : 'status'}>{msg.text}</div>}

        {tab === 'coins' && (
          <>
            <div className="crumb-actions">
              <button className="sbtn gc" disabled={busy || (signedIn && (store?.crumbs || 0) < 50)} onClick={shout}>SHOUTOUT GOOSE · 50</button>
              <button className="sbtn gc" disabled={busy || (signedIn && (store?.crumbs || 0) < 25)} onClick={extraCrate}>EXTRA CRATE · 25</button>
            </div>
            <div className="k fine">
              Shoutout Goose flies your player name across everyone's game. Send gifts from the Leaderboard.
              Second Chance costs 10 crumbs. Golden Crumbs have no cash value and can't be cashed out.
            </div>
          </>
        )}
        {loading && !catalog.length ? <div className="k" style={{ textAlign: 'center', padding: 20 }}>Loading the shop…</div> : (
          <ul className="shop-list">
            {list.map(item => (
              <ItemCard key={item.sku} item={item} owns={owns} equipped={equipped} signedIn={signedIn} busy={busy}
                onBuy={buy} onBucks={bucks} onEquip={onEquip} catalog={catalog} />
            ))}
            {!list.length && <li className="k" style={{ padding: 12 }}>Nothing here yet.</li>}
          </ul>
        )}
        <div className="k" style={{ fontSize: 10, textAlign: 'center' }}>
          Payments by Stripe. Golden Crumbs are bought; Bread Bucks are earned by playing (1 per 1,000 points, Founders 2x).
        </div>
        <button className="btn alt" onClick={onClose}>BACK TO THE BLOCK</button>
      </div>
      <Credit />
    </section>
  );
}
