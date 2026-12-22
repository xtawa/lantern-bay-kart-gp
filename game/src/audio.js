// Synthesized WebAudio: engine hum, item jingles, countdown beeps and a
// breezy pentatonic loop. Everything starts on the first user gesture.
let ctx = null, master = null, engineOsc = null, engineGain = null, musicTimer = null;
let muted = false, noteStep = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
  engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 60;
  const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 700;
  engineGain = ctx.createGain(); engineGain.gain.value = 0;
  engineOsc.connect(filt).connect(engineGain).connect(master);
  engineOsc.start();
  musicTimer = setInterval(scheduleNote, 240);
}

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}

const MELODY = [523, 587, 659, 784, 659, 587, 523, 440, 523, 659, 784, 880, 784, 659, 587, 523];
const BASS = [131, 131, 175, 196];
function scheduleNote() {
  if (!ctx || muted) return;
  const i = noteStep++;
  tone(MELODY[i % MELODY.length], 0.22, 'triangle', 0.045);
  if (i % 4 === 0) tone(BASS[(i / 4 | 0) % BASS.length], 0.9, 'sine', 0.07);
}

export function setEngine(speedFrac, racing) {
  if (!ctx) return;
  const target = racing ? 55 + speedFrac * 165 : 0;
  engineOsc.frequency.setTargetAtTime(Math.max(40, target), ctx.currentTime, 0.06);
  engineGain.gain.setTargetAtTime(racing ? 0.028 + speedFrac * 0.03 : 0, ctx.currentTime, 0.1);
}

export const sfx = {
  count(final) { tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.12); },
  pickup() { tone(784, 0.12, 'triangle', 0.16); tone(1175, 0.2, 'triangle', 0.16, null, 0.09); },
  boost() { tone(220, 0.55, 'sawtooth', 0.1, 880); },
  shield() { tone(659, 0.3, 'sine', 0.14, 988); },
  drop() { tone(392, 0.18, 'triangle', 0.12, 262); },
  comet() { tone(1047, 0.45, 'sine', 0.13, 2093); },
  spin() { tone(660, 0.5, 'square', 0.08, 165); },
  bump() { tone(98, 0.16, 'sine', 0.2, 55); },
  lap(final) { tone(659, 0.16, 'triangle', 0.16); tone(final ? 1047 : 880, 0.3, 'triangle', 0.16, null, 0.14); },
  finish() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.42, 'triangle', 0.16, null, i * 0.15)); },
  click() { tone(880, 0.08, 'triangle', 0.1); },
};

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;
