// audio.js — synthesized WebAudio only: footsteps, key chimes, the smash of
// a cracked wall, a warden's sting, and the finish fanfare. No files.

let ctx = null;
let muted = false;

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.2, freq = 800, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  unlock() { ensure(); },
  step() { noise(0.05, 0.05, 500); },
  bump() { tone(90, 0.09, 'triangle', 0.14, 60); noise(0.06, 0.08, 400); },
  key() { tone(1180, 0.14, 'sine', 0.14); tone(1760, 0.2, 'sine', 0.12, null, 0.07); },
  silver() { tone(880, 0.12, 'triangle', 0.13); tone(1320, 0.16, 'triangle', 0.11, null, 0.06); },
  oil() { tone(520, 0.18, 'sine', 0.12, 780); },
  chalk() { noise(0.09, 0.1, 2400); },
  gate() { noise(0.35, 0.14, 900); tone(140, 0.35, 'square', 0.05, 90); },
  smash() { noise(0.4, 0.3, 700); tone(70, 0.35, 'triangle', 0.22, 45); noise(0.25, 0.16, 1600, 0.05); },
  locked() { tone(220, 0.12, 'square', 0.08); tone(185, 0.16, 'square', 0.08, null, 0.1); },
  deadEnd() { tone(330, 0.16, 'sine', 0.07, 262); },
  sting() { tone(740, 0.4, 'sawtooth', 0.14, 196); noise(0.3, 0.12, 1200); },
  heart() { tone(196, 0.5, 'sine', 0.16, 98); },
  medal() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.14, null, i * 0.11)); },
  fanfare() {
    [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, 'triangle', 0.15, null, i * 0.12));
    noise(0.6, 0.05, 4000, 0.3);
  },
  click() { tone(660, 0.06, 'sine', 0.08); },
};
