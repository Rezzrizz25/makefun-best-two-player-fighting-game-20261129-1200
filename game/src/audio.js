// Ember Clash — synthesized sound.
// One clear job: every sound is built from WebAudio oscillators and filtered
// noise at run time. No audio files, no network. Silent until the first
// interaction (browsers require a gesture before audio may start).

let ctx = null;
let master = null;
let enabled = true;

function ensureContext() {
  if (ctx) return ctx;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  } catch {
    // Headless or audio-less environments: the game stays silent, never broken.
    return null;
  }
  return ctx;
}

// Call from any user gesture (key, click) so the context may start.
export function unlockAudio() {
  const c = ensureContext();
  if (c && c.state === 'suspended') c.resume();
}

function tone(freq, dur, type, vol, slideTo) {
  if (!enabled) return;
  const c = ensureContext();
  if (!c) return;
  const t0 = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq) {
  if (!enabled) return;
  const c = ensureContext();
  if (!c) return;
  const t0 = c.currentTime;
  const length = Math.max(1, Math.floor(c.sampleRate * dur));
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = c.createBufferSource();
  source.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = c.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(t0);
}

export const sfx = {
  lightHit() { noiseBurst(0.08, 0.5, 3200); tone(180, 0.08, 'square', 0.25, 90); },
  heavyHit() { noiseBurst(0.16, 0.7, 1800); tone(120, 0.18, 'square', 0.4, 45); tone(60, 0.2, 'sine', 0.5, 30); },
  block() { tone(900, 0.06, 'triangle', 0.3, 500); noiseBurst(0.05, 0.25, 6000); },
  whoosh() { noiseBurst(0.12, 0.3, 1200); },
  jump() { tone(280, 0.14, 'sine', 0.2, 620); },
  land() { noiseBurst(0.06, 0.3, 900); },
  dash() { noiseBurst(0.1, 0.25, 2400); },
  projectile() { tone(520, 0.2, 'sawtooth', 0.18, 180); noiseBurst(0.14, 0.2, 2800); },
  super() { tone(90, 0.5, 'sawtooth', 0.4, 320); tone(180, 0.5, 'square', 0.2, 720); noiseBurst(0.4, 0.4, 2000); },
  bell() { tone(880, 0.9, 'sine', 0.4); tone(1320, 0.7, 'sine', 0.2); tone(1760, 0.5, 'sine', 0.12); },
  ko() { tone(440, 0.7, 'sawtooth', 0.35, 55); noiseBurst(0.5, 0.5, 900); },
  select() { tone(660, 0.08, 'triangle', 0.3, 880); },
  confirm() { tone(520, 0.1, 'triangle', 0.3, 780); tone(780, 0.14, 'triangle', 0.3, 1040); },
};

export function setSoundEnabled(value) {
  enabled = value;
}
