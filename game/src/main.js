// Boot + game loop: screens, pause/mute/restart, screenshot scenes.
import { makeRng } from './random.js';
import { createRace, updateRace, startCountdown, useItem, player } from './world.js';
import { render, makeScenery } from './render.js';
import { initInput, input, takePress, clearPresses } from './input.js';
import { initAudio, setEngine, toggleMute, isMuted, sfx } from './audio.js';
import { applyShot } from './shots.js';
import { track } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1);
const shotName = params.get('shot');

let state = createRace(makeRng(seed * 7919 + 13));
const scenery = makeScenery(7);
state.paused = false; state.muted = false;

if (shotName) applyShot(state, shotName);

function freshRace() {
  const muted = state.muted;
  state = createRace(makeRng((Math.random() * 1e9) | 0));
  state.paused = false; state.muted = muted;
  startCountdown(state);
  clearPresses();
}

initInput(canvas, () => initAudio());

function handlePresses() {
  if (takePress('KeyM')) state.muted = toggleMute();
  if (state.screen === 'title') {
    if (takePress('Enter') || takePress('Space') || takePress('MouseClick')) {
      sfx.click(); startCountdown(state); clearPresses();
    }
    return;
  }
  if (takePress('KeyP') || takePress('Escape')) {
    if (state.screen === 'race' || state.screen === 'countdown') state.paused = !state.paused;
  }
  if (takePress('KeyR') && state.screen !== 'title') { freshRace(); return; }
  if (state.screen === 'race' && !state.paused) {
    if (takePress('Space') || takePress('MouseClick')) useItem(state, player(state));
  }
  if (state.screen === 'finish') {
    if (takePress('Enter') || takePress('MouseClick')) { sfx.click(); freshRace(); }
  }
  clearPresses();
}

let last = performance.now();
let shotReady = false;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.frozen) {
    handlePresses();
    if (!state.paused) {
      // Two half-steps keep kart collisions stable at low frame rates.
      updateRace(state, input, dt / 2);
      updateRace(state, input, dt / 2);
    }
    const p = player(state);
    setEngine(Math.min(1, Math.abs(p.speed) / 95), state.screen === 'race' && !state.paused);
    state.muted = isMuted();
  }
  render(ctx, state, scenery, state.frozen ? 0 : dt);
  if (shotName && !shotReady) { shotReady = true; window.__shotReady = true; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handle for automated play-testing.
window.__game = {
  track,
  get state() { return state; },
  start() { if (state.screen === 'title') startCountdown(state); },
  restart: freshRace,
};
