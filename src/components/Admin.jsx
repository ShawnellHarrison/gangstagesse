import { useEffect, useState } from 'react';
import { fmt } from '../game/save.js';
import { DEFAULTS, NUMBER_FIELDS, POINT_FIELDS, sanitize, applySettings } from '../game/settings.js';
import {
  adminListPlayers, adminUpdatePlayer, adminListScores, adminSetScoreHidden,
  adminDeleteScore, adminSaveSettings, getSettings, adminListShoutouts, adminHideShoutout,
} from '../lib/cloud.js';

const when = iso => (iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');

// Admin panel at #admin. Every action is also enforced by the database rules, so a
// non-admin who opens this page sees nothing and can change nothing.
export function AdminPanel({ online, session, profile, onClose, onLogin }) {
  const [tab, setTab] = useState('players');

  let body;
  if (!online) body = <div className="box">Online features aren’t set up yet. Add your Supabase URL and anon key (see SETUP.md), then reload.</div>;
  else if (!session) body = (
    <div className="box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <span>Sign in with your admin account to continue.</span>
      <button className="btn" onClick={onLogin}>LOG IN</button>
    </div>
  );
  else if (!profile) body = <div className="k">Loading your account…</div>;
  else if (!profile.is_admin) body = (
    <div className="box">
      This account ({session.user.email}) isn’t an admin. To make it one, run this once in the Supabase SQL editor:
      <pre className="code">{`update public.profiles set is_admin = true\n where id = (select id from auth.users\n   where email = '${session.user.email}');`}</pre>
      Then reload this page.
    </div>
  );
  else body = (
    <>
      <div className="tabs" role="tablist">
        {[['players', 'PLAYERS'], ['scores', 'SCORES'], ['shoutouts', 'SHOUTOUTS'], ['settings', 'GAME SETTINGS']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'players' && <Players me={session.user.id} />}
      {tab === 'scores' && <Scores />}
      {tab === 'shoutouts' && <Shoutouts />}
      {tab === 'settings' && <Settings me={session.user.id} />}
    </>
  );

  return (
    <div className="admin">
      <header className="adm-head">
        <h1 className="disp">GANGTA GEESE · ADMIN</h1>
        <button className="btn alt small" onClick={onClose}>BACK TO GAME</button>
      </header>
      <main className="adm-main">{body}</main>
    </div>
  );
}

function useLoad(fn) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const reload = () => { setErr(null); fn().then(r => { if (r.error) setErr(r.error); else setData(r.data || []); }); };
  useEffect(reload, []);
  return [data, err, reload, setData];
}

function Players({ me }) {
  const [rows, err, reload, setRows] = useLoad(adminListPlayers);
  const [q, setQ] = useState('');
  const [note, setNote] = useState(null);
  const patch = async (id, p) => {
    const { error } = await adminUpdatePlayer(id, p);
    if (error) setNote({ type: 'err', text: error });
    else { setRows(rs => rs.map(r => (r.id === id ? { ...r, ...p } : r))); setNote(null); }
  };
  const list = (rows || []).filter(r => !q || (r.display_name + ' ' + r.email).toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="adm-sec">
      <div className="row">
        <label className="fld" style={{ flex: 1 }}><span>Search players</span><input value={q} onChange={e => setQ(e.target.value)} placeholder="Name or email" /></label>
        <button className="btn alt small" onClick={reload}>REFRESH</button>
      </div>
      {err && <div className="msg err">{err}</div>}
      {note && <div className={'msg ' + note.type}>{note.text}</div>}
      {!rows && !err && <div className="k">Loading…</div>}
      {rows && <div className="k">{rows.length} players · {rows.filter(r => r.banned).length} banned</div>}
      <div className="scroll">
        <table className="t adm">
          <thead><tr><th scope="col" style={{ width: '30%' }}>PLAYER</th><th scope="col" style={{ width: '16%' }}>BEST</th><th scope="col" style={{ width: '16%' }}>LIFETIME</th><th scope="col" style={{ width: '14%' }}>LAST SEEN</th><th scope="col" style={{ width: '24%' }}>ACTIONS</th></tr></thead>
          <tbody>
            {list.map(r => (
              <tr key={r.id} className={r.banned ? 'banned' : ''}>
                <th scope="row"><b>{r.display_name}</b>{r.is_admin ? <span className="tag">ADMIN</span> : null}{r.banned ? <span className="tag red">BANNED</span> : null}<br /><span className="k">{r.email}</span></th>
                <td>{fmt(r.high_score)}</td>
                <td>{fmt(r.lifetime)}</td>
                <td>{when(r.last_sign_in_at)}</td>
                <td>
                  {r.id !== me && (
                    <span className="acts">
                      <button className="mini" onClick={() => patch(r.id, { banned: !r.banned })}>{r.banned ? 'Unban' : 'Ban'}</button>
                      <button className="mini" onClick={() => { const n = window.prompt('New name (2–20 characters)', r.display_name); if (n && n.trim().length >= 2) patch(r.id, { display_name: n.trim().slice(0, 20) }); }}>Rename</button>
                      <button className="mini" onClick={() => patch(r.id, { is_admin: !r.is_admin })}>{r.is_admin ? 'Remove admin' : 'Make admin'}</button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Scores() {
  const [rows, err, reload, setRows] = useLoad(() => adminListScores(150));
  const [note, setNote] = useState(null);
  const hide = async (id, hidden) => {
    const { error } = await adminSetScoreHidden(id, hidden);
    if (error) setNote({ type: 'err', text: error }); else setRows(rs => rs.map(r => (r.id === id ? { ...r, hidden } : r)));
  };
  const del = async id => {
    const { error } = await adminDeleteScore(id);
    if (error) setNote({ type: 'err', text: error }); else setRows(rs => rs.filter(r => r.id !== id));
  };
  return (
    <section className="adm-sec">
      <div className="row"><span className="k">Newest 150 runs. Hidden scores stay in the database but leave the leaderboard.</span><button className="btn alt small" onClick={reload}>REFRESH</button></div>
      {err && <div className="msg err">{err}</div>}
      {note && <div className={'msg ' + note.type}>{note.text}</div>}
      {!rows && !err && <div className="k">Loading…</div>}
      <div className="scroll">
        <table className="t adm">
          <thead><tr><th scope="col" style={{ width: '30%' }}>PLAYER</th><th scope="col" style={{ width: '18%' }}>SCORE</th><th scope="col" style={{ width: '10%' }}>ROUND</th><th scope="col" style={{ width: '18%' }}>WHEN</th><th scope="col" style={{ width: '24%' }}>ACTIONS</th></tr></thead>
          <tbody>
            {(rows || []).map(r => (
              <tr key={r.id} className={r.hidden ? 'banned' : ''}>
                <th scope="row">{r.profiles?.display_name || '—'}{r.hidden ? <span className="tag red">HIDDEN</span> : null}</th>
                <td><b>{fmt(r.score)}</b></td>
                <td>{r.round}</td>
                <td>{when(r.created_at)}</td>
                <td><span className="acts">
                  <button className="mini" onClick={() => hide(r.id, !r.hidden)}>{r.hidden ? 'Show' : 'Hide'}</button>
                  <button className="mini" onClick={() => { if (window.confirm('Delete this score for good?')) del(r.id); }}>Delete</button>
                </span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Shoutouts() {
  const [rows, err, reload, setRows] = useLoad(() => adminListShoutouts());
  const [note, setNote] = useState(null);
  const hide = async (id, hidden) => {
    const { error } = await adminHideShoutout(id, hidden);
    if (error) setNote({ type: 'err', text: error }); else setRows(rs => rs.map(r => (r.id === id ? { ...r, hidden } : r)));
  };
  return (
    <section className="adm-sec">
      <div className="row"><span className="k">Newest 100 Shoutout Geese (50 Golden Crumbs each). Hide one to stop it flying in other players' games. To stop a player for good, ban them in Players.</span><button className="btn alt small" onClick={reload}>REFRESH</button></div>
      {err && <div className="msg err">{err}</div>}
      {note && <div className={'msg ' + note.type}>{note.text}</div>}
      {!rows && !err && <div className="k">Loading…</div>}
      {rows && rows.length === 0 && <div className="box">No shoutouts yet.</div>}
      <div className="scroll">
        <table className="t adm">
          <thead><tr><th scope="col" style={{ width: '50%' }}>NAME SHOWN</th><th scope="col" style={{ width: '25%' }}>WHEN</th><th scope="col" style={{ width: '25%' }}>ACTIONS</th></tr></thead>
          <tbody>
            {(rows || []).map(r => (
              <tr key={r.id} className={r.hidden ? 'banned' : ''}>
                <th scope="row">{r.display_name}{r.hidden ? <span className="tag red">HIDDEN</span> : null}</th>
                <td>{when(r.created_at)}</td>
                <td><span className="acts"><button className="mini" onClick={() => hide(r.id, !r.hidden)}>{r.hidden ? 'Show' : 'Hide'}</button></span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Settings({ me }) {
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getSettings().then(({ data, error }) => {
      if (error) setNote({ type: 'err', text: error });
      const s = sanitize(data?.data);
      setForm({ ...s, tauntsText: s.taunts.join('\n') });
      setSaved(data?.updated_at || null);
    });
  }, []);
  if (!form) return <div className="k">Loading…</div>;
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const setPt = (k, v) => setForm(f => ({ ...f, points: { ...f.points, [k]: v } }));
  const save = async next => {
    setBusy(true); setNote(null);
    const clean = sanitize({ ...next, taunts: next.tauntsText.split('\n') });
    const { data, error } = await adminSaveSettings(clean, me);
    setBusy(false);
    if (error) { setNote({ type: 'err', text: error }); return; }
    applySettings(data.data);
    setForm({ ...clean, tauntsText: clean.taunts.join('\n') });
    setSaved(data.updated_at);
    setNote({ type: 'ok', text: 'Saved. Players get the new settings the next time they open the game.' });
  };
  return (
    <form className="adm-sec" onSubmit={ev => { ev.preventDefault(); save(form); }}>
      <div className="k">Last saved: {when(saved)}</div>
      <label className="fld"><span>Announcement on the title screen (blank for none)</span>
        <input value={form.announcement} maxLength={140} onChange={e => set('announcement', e.target.value)} placeholder="Double points weekend!" />
      </label>
      <h3 className="disp adm-h">DIFFICULTY</h3>
      <div className="adm-grid">
        {NUMBER_FIELDS.map(([k, label, min, max, step, help]) => (
          <label className="fld" key={k}><span>{label}</span>
            <input type="number" min={min} max={max} step={step} value={form[k]} onChange={e => set(k, e.target.value)} />
            <small>Default {DEFAULTS[k]}{help ? ' · ' + help : ''}</small>
          </label>
        ))}
      </div>
      <h3 className="disp adm-h">POINTS</h3>
      <div className="adm-grid">
        {POINT_FIELDS.map(([k, label]) => (
          <label className="fld" key={k}><span>{label}</span>
            <input type="number" min={0} max={100000} step={50} value={form.points[k]} onChange={e => setPt(k, e.target.value)} />
            <small>Default {fmt(DEFAULTS.points[k])}</small>
          </label>
        ))}
      </div>
      <h3 className="disp adm-h">HECKLER TAUNTS</h3>
      <label className="fld"><span>One per line, 40 characters max, up to 30. Repeat a line to make it show up more often.</span>
        <textarea rows={8} value={form.tauntsText} onChange={e => set('tauntsText', e.target.value)} />
      </label>
      {note && <div className={'msg ' + note.type} role="status">{note.text}</div>}
      <div className="duo">
        <button type="button" className="btn alt" disabled={busy} onClick={() => { if (window.confirm('Reset every setting to the defaults?')) save({ ...sanitize({}), tauntsText: DEFAULTS.taunts.join('\n') }); }}>RESET TO DEFAULTS</button>
        <button className="btn" disabled={busy}>{busy ? 'SAVING…' : 'SAVE SETTINGS'}</button>
      </div>
    </form>
  );
}
