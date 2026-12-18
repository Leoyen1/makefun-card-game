// Tiny WebAudio synth: every sound in Lanternfall is generated here,
// no audio files. A pentatonic pluck palette keeps the market musical.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, { type = 'sine', dur = 0.18, gain = 0.12, delay = 0, slide = 0 } = {}) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise({ dur = 0.12, gain = 0.08, delay = 0, freq = 1800 } = {}) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

// Pentatonic ladder (C D E G A) so random card plays still harmonise.
const SCALE = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3, 784.0];
let step = 0;

export const sfx = {
  draw() { tone(SCALE[step++ % SCALE.length], { type: 'triangle', dur: 0.12, gain: 0.05 }); },
  play() {
    tone(SCALE[step++ % SCALE.length], { type: 'triangle', dur: 0.22, gain: 0.1 });
    tone(SCALE[step++ % SCALE.length] * 2, { dur: 0.18, gain: 0.04, delay: 0.05 });
  },
  spell() {
    tone(880, { dur: 0.3, gain: 0.07, slide: 660 });
    noise({ dur: 0.2, gain: 0.03, freq: 3200 });
  },
  attack() { noise({ dur: 0.1, gain: 0.1, freq: 900 }); tone(140, { type: 'square', dur: 0.09, gain: 0.05, slide: -60 }); },
  hurt() { tone(196, { type: 'sawtooth', dur: 0.16, gain: 0.06, slide: -80 }); },
  heal() { tone(523.3, { dur: 0.25, gain: 0.07 }); tone(784.0, { dur: 0.3, gain: 0.06, delay: 0.09 }); },
  death() { tone(330, { type: 'triangle', dur: 0.35, gain: 0.08, slide: -220 }); noise({ dur: 0.18, gain: 0.05, freq: 600 }); },
  turn() { tone(392.0, { type: 'triangle', dur: 0.15, gain: 0.06 }); },
  error() { tone(155.6, { type: 'square', dur: 0.12, gain: 0.05 }); },
  win() { [523.3, 659.3, 784.0, 1046.5].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.4, gain: 0.1, delay: i * 0.13 })); },
  lose() { [392.0, 329.6, 261.6, 196.0].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.45, gain: 0.09, delay: i * 0.16 })); },
  select() { tone(659.3, { dur: 0.07, gain: 0.04 }); },
};
