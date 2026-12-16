import { useEffect, useMemo, useRef, useState } from 'react';
import { createEngine } from './game/engine.js';
import { loadSave, storeSave, pick, onSaveStored, SAVE_KEY } from './game/save.js';
import { audioOn, startMusic, stopMusic } from './game/audio.js';
import { TopBar, BottomTray, TitleScreen, GuideScreen, PauseScreen, SummaryScreen, OverScreen } from './components/Screens.jsx';
import { AccountScreen, LeaderboardScreen } from './components/Account.jsx';
import { AdminPanel } from './components/Admin.jsx';
import { RANKS } from './game/save.js';
import { BARKS } from './game/types.js';
import { applySettings, cfg } from './game/settings.js';
import { supabase, online } from './lib/supabase.js';
import { getSettings, syncProgress, getProfile, submitScore } from './lib/cloud.js';

const EMPTY_HUD = {
  mode: 'title', score: 0, mult: 1, round: 0, respect: 100, shells: 3,
  reloading: 0, fever: false, buff: null, track: new Array(10).fill('r'),
  needed: 6, boss: null,
};

const isAdminRoute = () => window.location.hash === '#admin';

export default function App() {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const saveRef = useRef(loadSave());
  const [save, setSave] = useState(saveRef.current);
  const [hud, setHud] = useState(EMPTY_HUD);
  const [screen, setScreen] = useState({ mode: 'title', data: null });
  const [summary, setSummary] = useState(null);
  const [over, setOver] = useState(null);
  const [nudge, setNudge] = useState(null);
  const [pauseQuip, setPauseQuip] = useState('');

  // accounts
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [recovery, setRecovery] = useState(false);
  const [overlay, setOverlay] = useState(null); // 'account' | 'leaderboard' | null
  const [admin, setAdmin] = useState(isAdminRoute());
  const [settingsVer, setSettingsVer] = useState(0);
  const [post, setPost] = useState(null); // game-over score posting status
  const pendingRef = useRef(null);
  const postedRef = useRef(null);
  const userId = session?.user?.id || null;

  useEffect(() => {
    if (screen.mode !== 'over') { setNudge(null); return; }
    const t = setTimeout(() => setNudge(pick(BARKS.taunt).toUpperCase()), 5000);
    return () => clearTimeout(t);
  }, [screen.mode, over]);

  useEffect(() => {
    if (screen.mode === 'pause') setPauseQuip(pick(BARKS.taunt).toUpperCase());
  }, [screen.mode]);

  useEffect(() => {
    const eng = createEngine({
      canvas: canvasRef.current,
      getSave: () => saveRef.current,
      setSave: s => { saveRef.current = s; storeSave(s); setSave({ ...s }); },
      onHud: snap => setHud(snap),
      onScreen: (mode, api) => {
        if (mode === 'summary') setSummary(api.summary());
        else if (mode === 'over') setOver(api.overInfo());
        else { setSummary(null); setOver(null); }
        setScreen({ mode, data: null });
      },
    });
    engineRef.current = eng;
    return () => eng.stop && eng.stop();
  }, []);

  const eng = () => engineRef.current;

  // ---- live game settings (difficulty, points, taunts, announcement) ----
  useEffect(() => {
    if (!online) return;
    getSettings().then(({ data }) => { if (data) { applySettings(data.data); setSettingsVer(v => v + 1); } });
  }, []);

  // ---- auth session ----
  useEffect(() => {
    if (!supabase) return undefined;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session || null);
      const url = new URL(window.location.href);
      if (url.searchParams.has('code')) { url.searchParams.delete('code'); window.history.replaceState(null, '', url.pathname + url.search + url.hash); }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s || null);
      if (event === 'PASSWORD_RECOVERY') { setRecovery(true); setOverlay('account'); }
      if (event === 'SIGNED_OUT') setProfile(null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // ---- merge this device's progress with the account when someone signs in ----
  const applyCloud = row => {
    if (!row) return;
    setProfile(row);
    const s = saveRef.current;
    if (row.high_score > s.high || row.lifetime > s.life) {
      const next = { ...s, high: Math.max(s.high, row.high_score), life: Math.max(s.life, row.lifetime) };
      saveRef.current = next;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
      setSave(next);
    }
  };

  useEffect(() => {
    if (!userId) return;
    const s = saveRef.current;
    syncProgress({ high: s.high, life: s.life, music: s.music }).then(({ data, error }) => {
      if (!error && data) applyCloud(data);
      else getProfile(userId).then(r => applyCloud(r.data));
    });
  }, [userId]);

  // push progress after each local save (debounced)
  useEffect(() => {
    if (!userId) return undefined;
    let timer = null, last = '';
    const off = onSaveStored(s => {
      const key = `${s.high}|${s.life}|${s.music}`;
      if (key === last) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        last = key;
        syncProgress({ high: s.high, life: s.life, music: s.music }).then(({ data }) => { if (data) setProfile(data); });
      }, 1500);
    });
    return () => { off(); clearTimeout(timer); };
  }, [userId]);

  // ---- post the score at game over (or hold it until the player logs in) ----
  const postScore = async (score, round) => {
    setPost({ state: 'posting', text: 'Posting your score…' });
    const { error } = await submitScore(userId, score, round);
    setPost(error ? { state: 'error', text: error } : { state: 'ok', text: 'Score posted to the leaderboard.' });
  };

  useEffect(() => {
    if (screen.mode !== 'over' || !over || postedRef.current === over) return;
    postedRef.current = over;
    pendingRef.current = null;
    if (!online || over.score <= 0) { setPost(null); return; }
    if (!userId) { pendingRef.current = { score: over.score, round: over.round }; setPost({ state: 'guest', text: 'Log in to post this score to the leaderboard.' }); return; }
    if (profile?.banned) { setPost({ state: 'error', text: 'This account is banned from the leaderboard.' }); return; }
    postScore(over.score, over.round);
  }, [screen.mode, over, userId]);

  useEffect(() => {
    if (userId && pendingRef.current && screen.mode === 'over') {
      const p = pendingRef.current; pendingRef.current = null;
      postScore(p.score, p.round);
    }
  }, [userId]);

  // ---- #admin route ----
  useEffect(() => {
    const onHash = () => setAdmin(isAdminRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => { if (admin && eng()) eng().pause(); }, [admin]);
  const closeAdmin = () => { window.history.replaceState(null, '', window.location.pathname + window.location.search); setAdmin(false); };

  const persistMusic = on => {
    const s = { ...saveRef.current, music: on };
    saveRef.current = s; storeSave(s); setSave(s);
    if (on) { audioOn(); startMusic(); } else stopMusic();
  };

  const playing = screen.mode !== 'title' && screen.mode !== 'guide';
  const show = useMemo(() => ({
    title: screen.mode === 'title', guide: screen.mode === 'guide',
    pause: screen.mode === 'pause', summary: screen.mode === 'summary',
    over: screen.mode === 'over',
  }), [screen.mode]);

  const account = { online, signedIn: !!session, name: profile?.display_name || null };

  return (
    <div className="app">
      <canvas
        ref={canvasRef}
        className="cv"
        style={{ cursor: screen.mode === 'play' ? 'none' : 'crosshair' }}
        aria-label="Game field: tap to fire"
      />
      {playing && <TopBar hud={hud} save={save} onPause={e => { e.stopPropagation(); e.preventDefault(); eng().pause(); }} />}
      {playing && <BottomTray hud={hud} />}
      {show.title && !overlay && (
        <TitleScreen
          save={save}
          account={account}
          announcement={cfg().announcement}
          settingsVer={settingsVer}
          onPlay={() => { audioOn(); eng().startGame(); }}
          onGuide={() => setScreen({ mode: 'guide', data: null })}
          onMusic={() => persistMusic(!save.music)}
          onAccount={() => setOverlay('account')}
          onLeaderboard={() => setOverlay('leaderboard')}
        />
      )}
      {show.guide && <GuideScreen onClose={() => setScreen({ mode: 'title', data: null })} />}
      {show.pause && !overlay && (
        <PauseScreen
          music={save.music}
          stats={{
            score: hud.score, mult: hud.mult, respect: hud.respect,
            life: save.life, rankIdx: RANKS.findIndex((r, i) => save.life >= r.min && (i === RANKS.length - 1 || save.life < RANKS[i + 1].min)),
            quip: pauseQuip,
          }}
          onResume={() => eng().resume()}
          onMusic={() => persistMusic(!save.music)}
          onQuit={() => eng().goTitle()}
        />
      )}
      {show.summary && summary && (
        <SummaryScreen s={summary} onNext={() => eng().nextRound()} onHome={() => eng().goTitle()} />
      )}
      {show.over && over && !overlay && (
        <OverScreen
          o={{ ...over, nudge }}
          post={post}
          online={online}
          onLogin={() => setOverlay('account')}
          onLeaderboard={() => setOverlay('leaderboard')}
          onReplay={() => { audioOn(); eng().startGame(); }}
          onHome={() => eng().goTitle()}
        />
      )}
      {overlay === 'account' && online && (
        <AccountScreen
          session={session}
          profile={profile}
          recovery={recovery}
          onClose={() => { setOverlay(null); setRecovery(false); }}
          onProfile={setProfile}
          onRecoveryDone={() => setRecovery(false)}
          onAdmin={() => { setOverlay(null); window.location.hash = 'admin'; }}
        />
      )}
      {overlay === 'leaderboard' && online && (
        <LeaderboardScreen session={session} onClose={() => setOverlay(null)} onLogin={() => setOverlay('account')} />
      )}
      {admin && (
        <AdminPanel online={online} session={session} profile={profile} onClose={closeAdmin} onLogin={() => { closeAdmin(); setOverlay('account'); }} />
      )}
    </div>
  );
}
