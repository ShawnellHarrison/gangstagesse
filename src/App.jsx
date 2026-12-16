import { useEffect, useMemo, useRef, useState } from 'react';
import { createEngine } from './game/engine.js';
import { loadSave, storeSave, pick } from './game/save.js';
import { audioOn, startMusic, stopMusic } from './game/audio.js';
import { TopBar, BottomTray, TitleScreen, GuideScreen, PauseScreen, SummaryScreen, OverScreen } from './components/Screens.jsx';
import { RANKS, fmt } from './game/save.js';
import { BARKS } from './game/types.js';

const EMPTY_HUD = {
  mode: 'title', score: 0, mult: 1, round: 0, respect: 100, shells: 3,
  reloading: 0, fever: false, buff: null, track: new Array(10).fill('r'),
  needed: 6, boss: null,
};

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
      {show.title && (
        <TitleScreen
          save={save}
          onPlay={() => { audioOn(); eng().startGame(); }}
          onGuide={() => setScreen({ mode: 'guide', data: null })}
          onMusic={() => persistMusic(!save.music)}
        />
      )}
      {show.guide && <GuideScreen onClose={() => setScreen({ mode: 'title', data: null })} />}
      {show.pause && (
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
      {show.over && over && (
        <OverScreen o={{ ...over, nudge }} onReplay={() => { audioOn(); eng().startGame(); }} onHome={() => eng().goTitle()} />
      )}
    </div>
  );
}
