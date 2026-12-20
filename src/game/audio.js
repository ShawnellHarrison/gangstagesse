let AC = null, master = null, musicG = null, musicTimer = null, nextNote = 0, step = 0, noiseBuf = null;

function ensure() {
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
      musicG = AC.createGain(); musicG.gain.value = 0.2; musicG.connect(AC.destination);
    } catch { AC = null; }
  }
  if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
}

export function audioOn() { ensure(); return !!AC; }

function tone(f, d, type = 'square', v = 0.3, f2 = null, when = 0, dest = null, filt = null) {
  if (!AC) return;
  const t = AC.currentTime + when, o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  let node = o;
  if (filt) { const bq = AC.createBiquadFilter(); bq.type = filt[0]; bq.frequency.value = filt[1]; o.connect(bq); node = bq; }
  node.connect(g); g.connect(dest || master);
  o.start(t); o.stop(t + d + 0.02);
}

function steps(freqs, each, type, v, filt, when = 0) {
  if (!AC) return;
  const t = AC.currentTime + when, o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  freqs.forEach((f, i) => o.frequency.setValueAtTime(f, t + i * each));
  g.gain.setValueAtTime(v, t);
  g.gain.setValueAtTime(v, t + freqs.length * each - 0.03);
  g.gain.exponentialRampToValueAtTime(0.001, t + freqs.length * each);
  let node = o;
  if (filt) { const bq = AC.createBiquadFilter(); bq.type = filt[0]; bq.frequency.value = filt[1]; o.connect(bq); node = bq; }
  node.connect(g); g.connect(master);
  o.start(t); o.stop(t + freqs.length * each + 0.02);
}

function noise(d, v = 0.3, fq = 2000, when = 0, dest = null, type = 'lowpass', fq2 = null) {
  if (!AC) return;
  if (!noiseBuf) {
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  }
  const t = AC.currentTime + when, s = AC.createBufferSource(), g = AC.createGain(), bq = AC.createBiquadFilter();
  s.buffer = noiseBuf; bq.type = type;
  bq.frequency.setValueAtTime(fq, t);
  if (fq2) bq.frequency.exponentialRampToValueAtTime(fq2, t + d);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  s.connect(bq); bq.connect(g); g.connect(dest || master);
  s.start(t); s.stop(t + d + 0.02);
}

const BASS = [0, -1, -1, 0, -1, -1, 3, -1, 0, -1, -1, 5, -1, 3, -1, -1];
const LEAD = [12, 15, 19, 15];

export function startMusic() {
  if (!AC || musicTimer) return;
  nextNote = AC.currentTime + 0.05; step = 0;
  const dur = 60 / 90 / 4;
  musicTimer = setInterval(() => {
    while (nextNote < AC.currentTime + 0.12) {
      const w = nextNote - AC.currentTime, s = step % 16, bar = Math.floor(step / 16) % 4, swing = s % 2 ? dur * 0.12 : 0;
      if (s === 0 || s === 7 || s === 10) tone(120, 0.28, 'sine', 0.8, 38, w, musicG);
      if (s === 4 || s === 12) { noise(0.16, 0.35, 1800, w, musicG, 'bandpass'); tone(190, 0.08, 'triangle', 0.2, 150, w, musicG); }
      if (s % 2 === 0 || s === 15) noise(0.03, s % 4 === 2 ? 0.14 : 0.08, 7500, w + swing, musicG, 'highpass');
      if (BASS[s] >= 0) tone(55 * Math.pow(2, BASS[s] / 12), dur * 1.8, 'square', 0.3, null, w, musicG, ['lowpass', 700]);
      if (bar % 2 === 1 && s % 4 === 2) tone(220 * Math.pow(2, LEAD[(s / 4) | 0] / 12) / 2, dur * 0.9, 'square', 0.06, null, w + swing, musicG, ['lowpass', 2400]);
      nextNote += dur; step++;
    }
  }, 25);
}

export function stopMusic() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
}

export const sfx = {
  blast() { tone(72, 0.38, 'sine', 0.75, 32); noise(0.05, 0.4, 3000); noise(0.12, 0.25, 1400); },
  honk(when = 0, big = false) {
    tone(340 * (big ? 0.6 : 1), 0.2, 'sawtooth', 0.22, 240, when, null, ['bandpass', 900]);
    tone(170 * (big ? 0.6 : 1), 0.2, 'square', 0.12, 120, when, null, ['lowpass', 700]);
    if (big) tone(55, 0.45, 'sine', 0.6, 40, when);
  },
  armor() { tone(1900, 0.08, 'triangle', 0.28); tone(2700, 0.25, 'triangle', 0.16, 2400, 0.02); noise(0.08, 0.25, 5000, 0, null, 'highpass'); },
  tommy() { noise(0.035, 0.32, 2600); tone(110, 0.05, 'square', 0.12, 70); },
  clink() { tone(2200, 0.06, 'triangle', 0.2); },
  laugh() { for (let i = 0; i < 4; i++) tone(440 - i * 15, 0.1, 'sawtooth', 0.16, 360 - i * 15, i * 0.13, null, ['bandpass', 1100]); tone(55, 0.6, 'sine', 0.55, 38); },
  bark(kind) {
    if (kind === 'launch') steps([300, 400, 500], 0.07, 'square', 0.14, ['bandpass', 1200]);
    else if (kind === 'juke') steps([620, 470, 350], 0.06, 'sawtooth', 0.12, ['bandpass', 1000]);
    else { steps([260, 230, 200, 180], 0.08, 'sawtooth', 0.14, ['bandpass', 800]); tone(52, 0.5, 'sine', 0.6, 36); }
  },
  woosh() { noise(0.25, 0.25, 400, 0, null, 'bandpass', 3200); },
  boing() { tone(180, 0.12, 'sine', 0.3, 560); tone(560, 0.14, 'sine', 0.2, 280, 0.12); },
  pickup() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.08, 'square', 0.18, null, i * 0.06)); },
  dry() { tone(900, 0.03, 'square', 0.08); },
  reload() { noise(0.04, 0.3, 4000, 0, null, 'highpass'); noise(0.04, 0.3, 4000, 0.18, null, 'highpass'); },
  // 808 Drop Pack: a sub-bass slide under every takedown
  drop808() { tone(70, 0.75, 'sine', 0.8, 32); tone(140, 0.08, 'square', 0.12, 70); noise(0.03, 0.25, 6000, 0, null, 'highpass'); },
  boom() { noise(0.7, 0.6, 900); tone(90, 0.6, 'sine', 0.6, 30); },
  miss() { tone(220, 0.12, 'triangle', 0.15, 160); },
  whiff() { steps([400, 300, 200, 140], 0.08, 'sawtooth', 0.16, ['bandpass', 600]); noise(0.3, 0.2, 600, 0, null, 'lowpass', 200); },
};
