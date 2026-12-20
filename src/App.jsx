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
import { getSettings, syncProgress, getProfile, submitScore, getCatalog, getStore, saveEquipped, awardRunBucks, doubleLastAward, getRecentShoutouts, reviveWithCrumbs, sendGift } from './lib/cloud.js';
import { ShopScreen } from './components/Shop.jsx';
import { setLoadout, loadout } from './game/cosmetics.js';
import { adsAvailable, showRewarded, prepareAds, DISPLAY_SLOT, AD_CLIENT } from './lib/ads.js';
import { fmt } from './game/save.js';

// Game-over display ad (only when configured, and never for Remove Ads / Founder owners).
function AdSlot() {
  const ref = useRef(null);
  useEffect(() => {
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* blocked */ }
  }, []);
  return (
    <div className="adslot">
      <ins ref={ref} className="adsbygoogle" style={{ display: 'block' }} data-ad-client={AD_CLIENT} data-ad-slot={DISPLAY_SLOT} data-ad-format="auto" data-full-width-responsive="true" />
      <div className="k">ADVERTISEMENT</div>
    </div>
  );
}

// ?checkout=success|cancel when Stripe sends the player back
function readCheckoutReturn() {
  const url = new URL(window.location.href);
  const state = url.searchParams.get('checkout');
  if (!state) return null;
  const sku = url.searchParams.get('sku');
  ['checkout', 'sku', 'session_id'].forEach(k => url.searchParams.delete(k));
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  return { state, sku };
}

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

  // Block Shop
  const [catalog, setCatalog] = useState([]);
  const [store, setStore] = useState(null);
  const [shopNotice, setShopNotice] = useState(null);
  const [shopLoading, setShopLoading] = useState(false);
  const [reward, setReward] = useState(null);   // Bread Bucks earned this game over
  const [reviveMsg, setReviveMsg] = useState(null);
  const [adBusy, setAdBusy] = useState(false);
  const checkoutRef = useRef(readCheckoutReturn());
  const awardedRef = useRef({ runId: -1, score: 0 });
  const [shopTab, setShopTab] = useState(null);
  const shoutIdRef = useRef(null);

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

  // ---- Block Shop: catalog, what this player owns, what they have equipped ----
  const loadCatalog = async () => {
    if (!online || catalog.length) return catalog;
    setShopLoading(true);
    const { data } = await getCatalog();
    setShopLoading(false);
    if (data) setCatalog(data);
    return data || [];
  };
  const refreshStore = async () => {
    if (!userId) return null;
    const { data } = await getStore();
    if (data) setStore(data);
    return data;
  };
  useEffect(() => { if (userId) refreshStore(); else setStore(null); }, [userId]);
  useEffect(() => { setLoadout(store?.equipped || {}, store?.owned || []); }, [store]);
  useEffect(() => { if (online && !loadout().adfree) prepareAds(); }, [store]);

  // Coming back from Stripe Checkout
  useEffect(() => {
    const ret = checkoutRef.current;
    if (!ret || !online) return undefined;
    setShopTab(ret.sku && ret.sku.startsWith('crumbs_') ? 'coins' : null); setOverlay('shop'); loadCatalog();
    if (ret.state !== 'success') { checkoutRef.current = null; setShopNotice({ type: 'info', text: 'Checkout canceled. You were not charged.' }); return undefined; }
    setShopNotice({ type: 'info', text: 'Payment received! Unlocking your item…' });
    if (!userId) return undefined; // wait for the session to load
    checkoutRef.current = null;
    let tries = 0, stop = false;
    const coinPack = ret.sku && ret.sku.startsWith('crumbs_');
    const want = s => {
      if (!s) return false;
      if (coinPack) return tries >= 2; // crumbs can be bought again, so give the webhook a few seconds
      if (ret.sku && ret.sku.startsWith('founder')) return !!s.founder_until && new Date(s.founder_until) > new Date();
      if (ret.sku === 'starter_pack') return ['xh_gold', 'arena_neon', 'adfree'].every(k => s.owned.includes(k));
      if (ret.sku === 'bundle_xh') return ['xh_gold', 'xh_graffiti', 'xh_thermal', 'xh_diamond'].every(k => s.owned.includes(k));
      return !ret.sku || s.owned.includes(ret.sku);
    };
    const poll = async () => {
      if (stop) return;
      const s = await refreshStore();
      if (want(s)) { setShopNotice({ type: 'ok', text: coinPack ? `Golden Crumbs added! You have ${fmt(s.crumbs || 0)}.` : 'Unlocked! Thanks for supporting Gangta Geese.' }); return; }
      if (++tries >= 15) { setShopNotice({ type: 'err', text: 'Your payment went through but the unlock is taking a while. It will show up shortly; reopen the shop in a minute.' }); return; }
      setTimeout(poll, 2000);
    };
    poll();
    return () => { stop = true; };
  }, [userId]);

  const equip = async (slot, sku) => {
    if (!userId || !store) return;
    const prev = store.equipped || {};
    const next = { ...prev };
    if (sku) next[slot] = sku; else delete next[slot];
    setStore(s => ({ ...s, equipped: next }));
    const { error } = await saveEquipped(userId, next);
    if (error) { setStore(s => ({ ...s, equipped: prev })); setShopNotice({ type: 'err', text: error }); }
  };

  // ---- Bread Bucks for each finished run (only the new points since a Second Chance) ----
  useEffect(() => {
    if (screen.mode !== 'over' || !over || !userId || !online || over.frenzy) return;
    const prev = awardedRef.current.runId === over.runId ? awardedRef.current.score : 0;
    const delta = over.score - prev;
    if (delta <= 0) { setReward(null); return; }
    let live = true;
    awardRunBucks(delta, over.round).then(({ data, error }) => {
      if (!live) return;
      if (error || !data) { setReward(null); return; }
      awardedRef.current = { runId: over.runId, score: over.score };
      setReward({ amount: data.amount, doubled: false });
      setStore(s => (s ? { ...s, bucks: data.bucks } : s));
    });
    return () => { live = false; };
  }, [screen.mode, over, userId]);
  useEffect(() => { if (screen.mode !== 'over') { setReviveMsg(null); setReward(null); } }, [screen.mode]);

  // Shoutout Goose: check for new shoutouts from any player every 15 seconds
  useEffect(() => {
    if (!online) return undefined;
    let stop = false;
    const tick = async () => {
      if (stop || document.hidden) return;
      const { data } = await getRecentShoutouts(shoutIdRef.current || 0);
      if (stop || !data) return;
      const first = shoutIdRef.current == null;
      data.forEach(sh => {
        // on the first check only replay the last minute, not ten minutes of backlog
        if (!first || Date.now() - new Date(sh.created_at).getTime() < 60000) eng() && eng().shoutout(sh.display_name);
        shoutIdRef.current = Math.max(shoutIdRef.current || 0, sh.id);
      });
      if (first && shoutIdRef.current == null) shoutIdRef.current = 0;
    };
    tick();
    const t = setInterval(tick, 15000);
    return () => { stop = true; clearInterval(t); };
  }, [online]);
  const onShoutout = sh => {
    shoutIdRef.current = Math.max(shoutIdRef.current || 0, sh.id);
    eng() && eng().shoutout(sh.display_name);
  };

  const reviveCrumbs = async () => {
    setReviveMsg(null); setAdBusy(true);
    const { data, error } = await reviveWithCrumbs();
    setAdBusy(false);
    if (error) { setReviveMsg(error); return; }
    setStore(s => (s ? { ...s, crumbs: data.crumbs } : s));
    eng().revive();
  };
  const revive = async () => {
    setReviveMsg(null);
    if (!loadout().adfree) {
      setAdBusy(true);
      const ok = await showRewarded('second_chance', { onStart: stopMusic });
      setAdBusy(false);
      if (!ok) { setReviveMsg('Watch the whole ad to get your Second Chance.'); return; }
    }
    eng().revive();
  };
  const doubleBucks = async () => {
    setAdBusy(true);
    const ok = await showRewarded('double_bucks', { onStart: stopMusic });
    if (!ok) { setAdBusy(false); return; }
    const { data } = await doubleLastAward();
    setAdBusy(false);
    if (data) { setReward(r => ({ ...r, amount: r.amount * 2, doubled: true })); setStore(s => (s ? { ...s, bucks: data.bucks } : s)); }
  };
  const openShop = (tab = null) => { setShopNotice(null); setShopTab(typeof tab === 'string' ? tab : null); setOverlay('shop'); loadCatalog(); if (userId) refreshStore(); };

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
      {playing && <BottomTray hud={hud} onWeapon={() => eng() && eng().cycleWeapon()} />}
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
          onShop={openShop}
          frenzyOwned={!!store?.owned?.includes('mode_frenzy')}
          onFrenzy={() => { audioOn(); eng().startGame({ frenzy: true }); }}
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
          extras={(
            <>
              {over.canRevive && (loadout().adfree || adsAvailable()) && (
                <button className="btn revive" disabled={adBusy} onClick={revive}>
                  {adBusy ? 'AD PLAYING…' : loadout().adfree ? 'SECOND CHANCE · FREE' : 'SECOND CHANCE · WATCH AD'}
                </button>
              )}
              {over.canRevive && !loadout().adfree && (store?.crumbs || 0) >= 10 && (
                <button className="btn revive" disabled={adBusy} onClick={reviveCrumbs}>SECOND CHANCE · 10 GOLDEN CRUMBS</button>
              )}
              {reviveMsg && <div className="msg err" role="alert">{reviveMsg}</div>}
              {reward && (
                <div className="msg ok reward" role="status">
                  <span>+{fmt(reward.amount)} Bread Bucks earned{reward.doubled ? ' (doubled!)' : ''}.
                    <button className="link" onClick={openShop}>Spend them</button></span>
                  {!reward.doubled && adsAvailable() && (
                    <button className="btn green" disabled={adBusy} onClick={doubleBucks}>{adBusy ? 'AD PLAYING…' : 'WATCH AD · DOUBLE IT'}</button>
                  )}
                </div>
              )}
              {DISPLAY_SLOT && AD_CLIENT && !loadout().adfree && <AdSlot />}
            </>
          )}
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
      {overlay === 'shop' && online && (
        <ShopScreen
          catalog={catalog}
          store={store}
          session={session}
          loading={shopLoading}
          notice={shopNotice}
          onClose={() => setOverlay(null)}
          onLogin={() => setOverlay('account')}
          onStore={setStore}
          onEquip={equip}
          initialTab={shopTab}
          onShoutout={onShoutout}
        />
      )}
      {overlay === 'leaderboard' && online && (
        <LeaderboardScreen session={session} onClose={() => setOverlay(null)} onLogin={() => setOverlay('account')}
          crumbs={store?.crumbs || 0} onCrumbs={n => setStore(st => (st ? { ...st, crumbs: n } : st))}
          onBuyCrumbs={() => openShop('coins')} sendGift={sendGift} />
      )}
      {admin && (
        <AdminPanel online={online} session={session} profile={profile} onClose={closeAdmin} onLogin={() => { closeAdmin(); setOverlay('account'); }} />
      )}
    </div>
  );
}
