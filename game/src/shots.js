// Deterministic screenshot scenes (?shot=race|grid|items|finish&seed=1).
// Each stages a real moment of the game — same simulation state, same
// renderer — then freezes it so captures are reproducible.
import { track } from './track.js';
import { TOTAL_LAPS } from './config.js';
import { updatePlaces, player } from './world.js';

function place(state, kart, s, lat, speed, lap, extra = {}) {
  const c = track.sampleAt(s);
  kart.x = c.x + c.nx * lat; kart.y = c.y + c.ny * lat;
  kart.heading = Math.atan2(c.ty, c.tx) + (extra.headingOff || 0);
  kart.vx = Math.cos(kart.heading) * speed; kart.vy = Math.sin(kart.heading) * speed;
  kart.speed = speed; kart.s = ((s % track.length) + track.length) % track.length;
  kart.lat = lat; kart.nearIdx = c.idx;
  kart.lap = lap; kart.progress = (lap - 1) * track.length + kart.s + (extra.progressOff || 0);
  Object.assign(kart, extra.fields || {});
}

function sparks(state, kart, colors, n = 26) {
  const fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x: kart.x - fx * (2 + state.rng() * 7) + (state.rng() - 0.5) * 5,
      y: kart.y - fy * (2 + state.rng() * 7) + (state.rng() - 0.5) * 5,
      z: 0.3 + state.rng() * 1.6, vx: -fx * 8, vy: -fy * 8, vz: 2,
      life: state.rng() * 0.3, maxLife: 0.8, size: 0.5,
      color: colors[(state.rng() * colors.length) | 0], gravity: 10, drag: 0.5,
    });
  }
}

export function applyShot(state, name) {
  const L = track.length;
  const p = player(state);
  state.frozen = true;
  state.time = 14.35;
  state.hintT = 0;

  if (name === 'grid') {
    state.screen = 'countdown';
    state.countdown = 3.1; state.countShown = 3;
    state.raceTime = 0;
  } else if (name === 'items') {
    // Final lap: shield up, comet in hand, a rival spinning on a peel,
    // crate row dead ahead.
    const s = 0.6 * L - 46;
    state.screen = 'race'; state.raceTime = 128.4;
    place(state, p, s, -2, 72, 3, { fields: { item: 'comet', shieldT: 6, bestLap: 52.8 } });
    place(state, state.karts[1], s + 34, 5, 30, 3, { fields: { spinT: 0.8, spinAngle: 2.4 } });
    place(state, state.karts[2], s + 58, -6, 74, 3);
    place(state, state.karts[3], s - 34, 8, 70, 3, { fields: { boostT: 1.2 } });
    place(state, state.karts[4], s + 96, 2, 73, 3);
    place(state, state.karts[5], s - 44, -7, 68, 3);
    place(state, state.karts[6], s - 78, 4, 66, 3);
    place(state, state.karts[7], s - 118, -3, 64, 3);
    state.peels.push({ x: 0, y: 0, life: 20, owner: 0, born: 0 });
    const pc = track.sampleAt(s + 30);
    state.peels[0].x = pc.x + pc.nx * -8.5; state.peels[0].y = pc.y + pc.ny * -8.5;
    const cc = track.sampleAt(s + 54);
    state.comets.push({ s: s + 54, lat: 7, owner: 3, speed: 118, life: 5, x: cc.x + cc.nx * 7, y: cc.y + cc.ny * 7 });
    state.banner = 'FINAL LAP!'; state.subBanner = 'Shield up — comet ready'; state.bannerT = 2.0;
    sparks(state, state.karts[3], ['#ff7847', '#ffd93b', '#fff3d6'], 20);
  } else if (name === 'finish') {
    const s = L - 26;
    state.screen = 'finish'; state.raceTime = 161.3;
    place(state, p, s, 0, 84, 3, { fields: { boostT: 1.4, bestLap: 51.9, finished: true, finishTime: 161.3 } });
    const gaps = [2.4, 4.1, 6.8, 9.3, 12.6, 16.2, 21.5];
    gaps.forEach((gap, i) => {
      place(state, state.karts[i + 1], s - 18 - i * 17, (i % 2 === 0 ? 6 : -6), 74 - i * 2, 3,
        { fields: { finished: i < 2, finishTime: i < 2 ? 161.3 + gap : null, bestLap: 52.4 + i * 0.7 } });
    });
    updatePlaces(state);
    state.results = state.karts.map((k, i) => ({
      name: k.name, paint: k.paint, isPlayer: k.isPlayer,
      time: 161.3 + (i === 0 ? 0 : gaps[i - 1]), bestLap: k.bestLap ?? 53 + i * 0.6,
    })).sort((a, b) => a.time - b.time);
    sparks(state, p, ['#ff5d8f', '#ffd93b', '#2ec4b6', '#5b8cff', '#c77dff'], 70);
  } else {
    // Cover shot: lap 2, mid-drift through the harbour bend, rivals either
    // side, crate row ahead, turbo in hand.
    const s = 0.34 * L - 58;
    state.screen = 'race'; state.raceTime = 74.6;
    place(state, p, s, 3, 69, 2, {
      headingOff: 0.16,
      fields: { item: 'turbo', drifting: 1, driftCharge: 0.85, steerVis: 1, bestLap: 54.2 },
    });
    place(state, state.karts[1], s + 30, -6, 71, 2, { fields: { item: 'shield' } });
    place(state, state.karts[2], s + 13, 9.5, 68, 2);
    place(state, state.karts[3], s - 24, -9, 70, 2, { fields: { boostT: 1.0 } });
    place(state, state.karts[4], s + 74, 4, 72, 2);
    place(state, state.karts[5], s - 38, 6, 67, 2);
    place(state, state.karts[6], s - 72, -5, 65, 2);
    place(state, state.karts[7], s - 112, 2, 63, 2);
    state.banner = 'LAP 2 / 3'; state.subBanner = 'Drift charged — release for boost!'; state.bannerT = 2.0;
    sparks(state, p, ['#59c2ff', '#c77dff', '#ffffff'], 34);
    sparks(state, state.karts[3], ['#ff7847', '#ffd93b'], 18);
  }

  updatePlaces(state);
  state.playerPlace = p.place;
  state.camHeading = p.heading - (p.drifting ? 0.1 : 0);
  return state;
}

export { TOTAL_LAPS };
