import { useEffect, useState } from 'react';
import { fmt } from '../game/save.js';
import { Credit } from './Credit.jsx';
import {
  sendMagicLink, signInWithPassword, signUpWithPassword, sendPasswordReset,
  updatePassword, signOut, setDisplayName, getLeaderboard,
} from '../lib/cloud.js';

// Leaderboard flair from the Block Shop (the server only sends flair a player really owns)
function Flair({ kind }) {
  const label = { flair_crown: 'Crown', flair_flame: 'Flame', flair_founder: 'Founder' }[kind] || 'Flair';
  return (
    <span className="fl" role="img" aria-label={label} title={label}>
      <svg width="18" height="18" viewBox="0 0 64 64" aria-hidden="true">
        {kind === 'flair_flame'
          ? <path d="M32 6 C42 20 52 26 48 42 C46 52 38 58 32 58 C22 58 14 50 16 38 C18 30 26 28 26 18 C30 22 32 28 32 30 C34 24 34 14 32 6Z" fill="#FF6A1F" />
          : <path d="M8 46 L12 16 L24 30 L32 10 L40 30 L52 16 L56 46 Z" fill={kind === 'flair_founder' ? '#B48CFF' : '#FFC83D'} stroke="#1A1633" strokeWidth="3" />}
      </svg>
    </span>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Msg({ m }) {
  if (!m) return null;
  return <div className={'msg ' + m.type} role={m.type === 'err' ? 'alert' : 'status'}>{m.text}</div>;
}

export function AccountScreen({ session, profile, recovery, onClose, onProfile, onRecoveryDone, onAdmin }) {
  const [tab, setTab] = useState('magic');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState(profile?.display_name || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => { setName(profile?.display_name || ''); }, [profile?.display_name]);

  const run = async (fn, ok) => {
    setBusy(true); setMsg(null);
    const { error } = await fn();
    setBusy(false);
    setMsg(error ? { type: 'err', text: error } : ok ? { type: 'ok', text: ok } : null);
    return !error;
  };

  const needEmail = () => {
    if (!EMAIL_RE.test(email.trim())) { setMsg({ type: 'err', text: 'Enter a valid email address.' }); return false; }
    return true;
  };

  // ---- set a new password after clicking a reset link ----
  if (recovery && session) {
    return (
      <section className="scr dim">
        <form className="card" onSubmit={async ev => {
          ev.preventDefault();
          if (password.length < 6) { setMsg({ type: 'err', text: 'Password must be at least 6 characters.' }); return; }
          if (await run(() => updatePassword(password), 'Password updated. You’re signed in.')) onRecoveryDone();
        }}>
          <h2 className="disp" style={{ fontSize: 26, color: 'var(--gold)' }}>NEW PASSWORD</h2>
          <label className="fld"><span>New password</span>
            <input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} minLength={6} required />
          </label>
          <Msg m={msg} />
          <button className="btn" disabled={busy}>{busy ? 'SAVING…' : 'SAVE PASSWORD'}</button>
          <button type="button" className="btn alt" onClick={onClose}>CLOSE</button>
        </form>
        <Credit />
      </section>
    );
  }

  // ---- signed in ----
  if (session) {
    const trimmed = name.trim();
    return (
      <section className="scr dim">
        <div className="card">
          <h2 className="disp" style={{ fontSize: 26, color: 'var(--gold)' }}>YOUR ACCOUNT</h2>
          <div className="k" style={{ marginTop: -6 }}>{session.user.email}</div>
          {profile?.banned && <div className="msg err">This account is banned from the leaderboard. You can still play.</div>}
          <form className="row" style={{ alignItems: 'flex-end' }} onSubmit={async ev => {
            ev.preventDefault();
            if (trimmed.length < 2 || trimmed.length > 20) { setMsg({ type: 'err', text: 'Name must be 2 to 20 characters.' }); return; }
            const { data, error } = await setDisplayName(session.user.id, trimmed);
            if (error) setMsg({ type: 'err', text: error });
            else { setMsg({ type: 'ok', text: 'Name saved.' }); onProfile({ ...profile, display_name: data.display_name }); }
          }}>
            <label className="fld" style={{ flex: 1 }}><span>Leaderboard name</span>
              <input value={name} maxLength={20} onChange={e => setName(e.target.value)} autoComplete="nickname" />
            </label>
            <button className="btn small" disabled={busy || trimmed === profile?.display_name}>SAVE</button>
          </form>
          <div className="g2">
            <div className="box"><div className="k">BEST SCORE</div><div className="v" style={{ color: 'var(--gold)' }}>{fmt(profile?.high_score || 0)}</div></div>
            <div className="box"><div className="k">LIFETIME</div><div className="v">{fmt(profile?.lifetime || 0)}</div></div>
          </div>
          <div className="k">Your progress saves to this account and follows you to any device you sign in on.</div>
          <Msg m={msg} />
          {profile?.is_admin && <button className="btn alt" onClick={onAdmin}>ADMIN PANEL</button>}
          <div className="duo">
            <button className="btn alt" onClick={() => run(signOut).then(ok => ok && onClose())}>SIGN OUT</button>
            <button className="btn" onClick={onClose}>BACK TO GAME</button>
          </div>
        </div>
        <Credit />
      </section>
    );
  }

  // ---- signed out ----
  return (
    <section className="scr dim">
      <div className="card">
        <h2 className="disp" style={{ fontSize: 26, color: 'var(--gold)' }}>LOG IN</h2>
        <div className="k" style={{ marginTop: -6 }}>Save your progress across devices and post scores to the leaderboard. Playing as a guest still works.</div>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'magic'} className={tab === 'magic' ? 'on' : ''} onClick={() => { setTab('magic'); setMsg(null); }}>MAGIC LINK</button>
          <button role="tab" aria-selected={tab === 'password'} className={tab === 'password' ? 'on' : ''} onClick={() => { setTab('password'); setMsg(null); }}>PASSWORD</button>
        </div>
        <label className="fld"><span>Email</span>
          <input type="email" inputMode="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
        </label>
        {tab === 'magic' ? (
          <>
            <div className="k">We email you a one-tap sign-in link. No password needed. New here? The link creates your account.</div>
            <Msg m={msg} />
            <button className="btn" disabled={busy} onClick={() => needEmail() && run(() => sendMagicLink(email.trim()), 'Link sent. Open it on this device to sign in.')}>
              {busy ? 'SENDING…' : 'EMAIL ME A LINK'}
            </button>
          </>
        ) : (
          <form style={{ display: 'flex', flexDirection: 'column', gap: 12 }} onSubmit={ev => {
            ev.preventDefault();
            if (!needEmail()) return;
            run(() => signInWithPassword(email.trim(), password)).then(ok => ok && onClose());
          }}>
            <label className="fld"><span>Password</span>
              <input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
            </label>
            <Msg m={msg} />
            <button className="btn" disabled={busy}>{busy ? 'SIGNING IN…' : 'SIGN IN'}</button>
            <div className="duo">
              <button type="button" className="btn alt" disabled={busy} onClick={() => {
                if (!needEmail()) return;
                if (password.length < 6) { setMsg({ type: 'err', text: 'Pick a password of at least 6 characters.' }); return; }
                run(() => signUpWithPassword(email.trim(), password), 'Account created. Check your email to confirm it, then sign in.');
              }}>CREATE ACCOUNT</button>
              <button type="button" className="btn alt" disabled={busy} onClick={() => needEmail() && run(() => sendPasswordReset(email.trim()), 'Reset link sent. Open it to set a new password.')}>FORGOT?</button>
            </div>
          </form>
        )}
        <button className="btn alt" onClick={onClose}>PLAY AS GUEST</button>
      </div>
      <Credit />
    </section>
  );
}

export const GIFTS = [
  { kind: 'bread', name: 'Bread', price: 1, color: '#E9B160' },
  { kind: 'chain', name: 'Gold Chain', price: 10, color: '#FFC83D' },
  { kind: 'crown', name: 'Crown', price: 50, color: '#FFD24A' },
  { kind: 'rain', name: 'Bread Rain', price: 100, color: '#9BE38A' },
];

export function GiftIcon({ kind, size = 18 }) {
  const body = {
    bread: <path d="M10 36 C6 18 18 12 32 12 C46 12 58 18 54 36 L54 52 L10 52 Z" fill="#E9B160" stroke="#1A1633" strokeWidth="4" />,
    chain: <g fill="none" stroke="#FFC83D" strokeWidth="6"><path d="M12 14 Q32 50 52 14" strokeDasharray="7 4" /><circle cx="32" cy="44" r="9" fill="#FFC83D" stroke="#1A1633" strokeWidth="3" /></g>,
    crown: <path d="M8 46 L12 16 L24 30 L32 10 L40 30 L52 16 L56 46 Z" fill="#FFD24A" stroke="#1A1633" strokeWidth="4" strokeLinejoin="round" />,
    rain: <g>{[[14, 14], [36, 8], [22, 34], [46, 30], [30, 52]].map(([x, y], i) => <rect key={i} x={x - 9} y={y - 5} width="18" height="10" fill="#9BE38A" stroke="#1F5E24" strokeWidth="2" transform={`rotate(${i * 25 - 20} ${x} ${y})`} />)}</g>,
  }[kind];
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">{body}</svg>;
}

export function LeaderboardScreen({ session, onClose, onLogin, crumbs, onCrumbs, onBuyCrumbs, sendGift }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState(null);
  const [giftFor, setGiftFor] = useState(null);
  const [giftMsg, setGiftMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState(null);
  const give = async (row, g) => {
    if ((crumbs || 0) < g.price) { setGiftMsg({ type: 'err', text: `You need ${g.price} Golden Crumbs.` }); return; }
    setBusy(true); setGiftMsg(null);
    const { data, error } = await sendGift(row.pid, g.kind);
    setBusy(false);
    if (error) { setGiftMsg({ type: 'err', text: error }); return; }
    onCrumbs && onCrumbs(data.crumbs);
    setRows(rs => rs.map(r => (r.pid === row.pid ? { ...r, gifts: data.received, top_gift: r.top_gift && GIFTS.find(x => x.kind === r.top_gift).price >= g.price ? r.top_gift : g.kind } : r)));
    setGiftMsg({ type: 'ok', text: `You sent ${row.display_name} a ${g.name}!` });
    setBurst({ pid: row.pid, kind: g.kind, at: Date.now() });
    setGiftFor(null);
  };
  const load = () => { setErr(null); getLeaderboard(25).then(({ data, error }) => { if (error) setErr(error); else setRows(data || []); }); };
  useEffect(load, []);
  return (
    <section className="scr dim">
      <div className="card">
        <h2 className="disp" style={{ fontSize: 26, color: 'var(--gold)' }}>LEADERBOARD</h2>
        <div className="k" style={{ marginTop: -6 }}>Best run per player.</div>
        {err && <div className="msg err" role="alert">{err} <button className="link" onClick={load}>Try again</button></div>}
        {!rows && !err && <div className="k">Loading…</div>}
        {rows && rows.length === 0 && <div className="box">No scores yet. Be the first on the board.</div>}
        {rows && rows.length > 0 && (
          <ol className="lb">
            {rows.map(r => (
              <li key={r.rank} className={(r.is_me ? 'me' : '') + (r.founder ? ' founder' : '')}>
                <span className="rk">{r.rank}</span>
                <span className="nm">{r.display_name}{r.is_me ? ' (you)' : ''}</span>
                {r.flair || r.founder ? <Flair kind={r.flair || 'flair_founder'} /> : null}
                {r.gifts > 0 && (
                  <span className={'gf' + (burst && burst.pid === r.pid ? ' pop' : '')} key={burst && burst.pid === r.pid ? burst.at : 'g'} title={`${fmt(r.gifts)} crumbs in gifts`}>
                    <GiftIcon kind={r.top_gift || 'bread'} size={16} />{fmt(r.gifts)}
                  </span>
                )}
                <span className="rd">R{r.round}</span>
                <span className="sc">{fmt(r.score)}</span>
                {session && !r.is_me && r.pid && (
                  <button className="gift-btn" aria-label={`Send ${r.display_name} a gift`} aria-expanded={giftFor === r.pid}
                    onClick={() => { setGiftMsg(null); setGiftFor(giftFor === r.pid ? null : r.pid); }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="9" width="18" height="12" rx="2" /><path d="M3 13h18M12 9v12M12 9C9 9 7 7 8 5s4 0 4 4c0-4 3-6 4-4s-1 4-4 4" /></svg>
                  </button>
                )}
                {giftFor === r.pid && (
                  <div className="gift-pick" role="group" aria-label="Pick a gift">
                    {GIFTS.map(g => (
                      <button key={g.kind} disabled={busy} onClick={() => give(r, g)}>
                        <GiftIcon kind={g.kind} size={26} />
                        <span>{g.name}</span>
                        <b>{g.price}</b>
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
        {session && (
          <div className="k" style={{ textAlign: 'center' }}>
            Tap the gift icon to send a player a gift. You have <b style={{ color: 'var(--gold)' }}>{fmt(crumbs || 0)}</b> Golden Crumbs.
            {' '}<button className="link" onClick={onBuyCrumbs}>Get crumbs</button>
          </div>
        )}
        {giftMsg && <div className={'msg ' + giftMsg.type} role={giftMsg.type === 'err' ? 'alert' : 'status'}>{giftMsg.text}</div>}
        {!session && <button className="btn alt" onClick={onLogin}>LOG IN TO GET ON THE BOARD</button>}
        <button className="btn" onClick={onClose}>BACK</button>
      </div>
      <Credit />
    </section>
  );
}
