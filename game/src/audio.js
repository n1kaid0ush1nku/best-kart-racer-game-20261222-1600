// audio.js — every sound is synthesized: a puttering engine, countdown
// beeps, item chimes, boost whoosh and a pentatonic festival loop.
// Nothing loads, nothing phones home; M mutes the lot.

let ctx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let muted = false;
let musicTimer = 0;
let musicIndex = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  // Engine: sawtooth through a lowpass, pitch follows the player's speed.
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 620;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(filter).connect(engineGain).connect(master);
  engineOsc.start();
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

export function engineSound(speedRatio, racing) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(58 + speedRatio * 190, t, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.045 + speedRatio * 0.05 : 0, t, 0.09);
}

function tone(freq, dur, { type = 'sine', gain = 0.16, slide = 0, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain = 0.12, freq = 900) {
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const len = Math.max(1, (ctx.sampleRate * dur) | 0);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  countBeep(final) { tone(final ? 880 : 440, final ? 0.5 : 0.18, { type: 'square', gain: 0.1 }); },
  pickup() { tone(660, 0.12, { gain: 0.14 }); tone(990, 0.16, { gain: 0.14, delay: 0.07 }); },
  boost() { noiseBurst(0.55, 0.16, 700); tone(220, 0.5, { type: 'sawtooth', gain: 0.07, slide: 520 }); },
  miniTurbo() { noiseBurst(0.3, 0.1, 1200); tone(520, 0.28, { gain: 0.1, slide: 420 }); },
  shield() { tone(523, 0.3, { gain: 0.12 }); tone(784, 0.34, { gain: 0.1, delay: 0.08 }); },
  ink() { tone(300, 0.22, { type: 'triangle', gain: 0.14, slide: -170 }); },
  firefly() { tone(1180, 0.4, { gain: 0.1, slide: 700 }); },
  spin() { tone(700, 0.55, { type: 'triangle', gain: 0.16, slide: -520 }); noiseBurst(0.3, 0.08, 500); },
  block() { tone(392, 0.2, { type: 'square', gain: 0.08 }); tone(587, 0.26, { gain: 0.1, delay: 0.06 }); },
  lap() { tone(784, 0.16, { gain: 0.13 }); tone(1047, 0.24, { gain: 0.13, delay: 0.11 }); },
  bump() { noiseBurst(0.1, 0.07, 320); },
  finish(win) {
    const notes = win ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 659];
    notes.forEach((f, i) => tone(f, 0.34, { type: 'triangle', gain: 0.15, delay: i * 0.13 }));
  },
};

// A light pentatonic loop over a soft bass pulse, stepped from the game loop.
const MELODY = [523, 587, 659, 784, 659, 587, 523, 587, 440, 523, 587, 659, 587, 523, 440, 392];
export function musicStep(dt, racing) {
  if (!ctx || !racing || muted) return;
  musicTimer -= dt;
  if (musicTimer > 0) return;
  musicTimer = 0.24;
  const note = MELODY[musicIndex % MELODY.length];
  tone(note, 0.22, { type: 'triangle', gain: 0.045 });
  if (musicIndex % 4 === 0) tone(note / 2, 0.5, { type: 'sine', gain: 0.07 });
  if (musicIndex % 2 === 1) noiseBurst(0.03, 0.012, 6000);
  musicIndex++;
}
