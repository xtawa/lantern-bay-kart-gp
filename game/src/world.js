// Race simulation: karts, drift physics, AI rivals, items, laps, standings.
import { RACERS, TOTAL_LAPS, HALF_WIDTH, KART_RADIUS } from './config.js';
import { track, CRATE_ROWS, CRATE_LATS } from './track.js';
import { clamp, angleWrap } from './random.js';
import { sfx } from './audio.js';

const MAX_SPEED = 80;
const GRID_ORDER = [1, 2, 3, 4, 0, 5, 6, 7]; // player starts 5th, mid-pack

export function createRace(rng) {
  const karts = RACERS.map((r, i) => {
    const slot = GRID_ORDER.indexOf(i);
    const row = Math.floor(slot / 2), col = slot % 2;
    const s = -14 - row * 12, lat = col === 0 ? -6.5 : 6.5;
    const c = track.sampleAt(s);
    return {
      idx: i, name: r.name, paint: r.paint, accent: r.accent, helmet: r.helmet,
      isPlayer: i === 0, skill: r.skill,
      x: c.x + c.nx * lat, y: c.y + c.ny * lat,
      heading: Math.atan2(c.ty, c.tx), vx: 0, vy: 0, speed: 0,
      s, lat, nearIdx: c.idx, progress: s, lap: 1, lapStart: 0, bestLap: null, lastLap: null,
      item: null, itemTimer: 0, shieldT: 0, boostT: 0, spinT: 0, spinAngle: 0,
      drifting: 0, driftCharge: 0, steerVis: 0, offTrack: false,
      finished: false, finishTime: null, place: slot + 1,
      offsetPhase: rng() * Math.PI * 2, offsetBase: (rng() - 0.5) * 10,
      aggression: 0.85 + rng() * 0.3,
    };
  });
  const crates = [];
  for (const f of CRATE_ROWS) for (const lat of CRATE_LATS) {
    const s = f * track.length, c = track.sampleAt(s);
    crates.push({ s, lat, x: c.x + c.nx * lat, y: c.y + c.ny * lat, active: true, respawn: 0, phase: rng() * 6.28 });
  }
  return {
    screen: 'title', time: 0, raceTime: 0, countdown: 0, countShown: 4,
    karts, crates, peels: [], comets: [], particles: [],
    banner: '', bannerT: 0, subBanner: '', shake: 0, rng,
    playerPlace: 5, placeFlashT: 0, hintT: 9, results: null, frozen: false,
  };
}

export function player(state) { return state.karts[0]; }

export function startCountdown(state) {
  state.screen = 'countdown';
  state.countdown = 3.6; state.countShown = 4;
  state.raceTime = 0; state.hintT = 9;
}

function banner(state, text, sub = '') {
  state.banner = text; state.subBanner = sub; state.bannerT = 2.2;
}

function spawnParticles(state, x, y, n, opts = {}) {
  for (let i = 0; i < n; i++) {
    const a = state.rng() * Math.PI * 2, sp = (opts.spread ?? 9) * (0.3 + state.rng());
    state.particles.push({
      x, y, z: opts.z ?? 0.6, vx: Math.cos(a) * sp + (opts.vx ?? 0), vy: Math.sin(a) * sp + (opts.vy ?? 0),
      vz: (opts.vz ?? 6) * state.rng(), life: 0, maxLife: opts.life ?? 0.7,
      size: opts.size ?? 0.55, color: opts.colors ? opts.colors[(state.rng() * opts.colors.length) | 0] : (opts.color ?? '#ffd93b'),
      gravity: opts.gravity ?? 14, drag: opts.drag ?? 0.6,
    });
  }
}

function rollItem(state, kart) {
  const behind = kart.place / state.karts.length; // 0 front … 1 back
  const r = state.rng();
  if (r < 0.34 - behind * 0.1) return 'turbo';
  if (r < 0.58) return 'shield';
  if (r < 0.8 - behind * 0.18) return 'peel';
  return 'comet';
}

export function useItem(state, kart) {
  if (!kart.item || kart.finished) return;
  const item = kart.item; kart.item = null;
  const fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
  if (item === 'turbo') {
    kart.boostT = Math.max(kart.boostT, 1.7);
    if (kart.isPlayer) { sfx.boost(); banner(state, 'TURBO PEPPER!'); }
  } else if (item === 'shield') {
    kart.shieldT = 9;
    if (kart.isPlayer) { sfx.shield(); banner(state, 'BUBBLE SHIELD!'); }
  } else if (item === 'peel') {
    state.peels.push({ x: kart.x - fx * 5, y: kart.y - fy * 5, life: 26, owner: kart.idx, born: state.time });
    if (kart.isPlayer) { sfx.drop(); banner(state, 'PEEL TRAP DROPPED!'); }
  } else if (item === 'comet') {
    state.comets.push({ s: kart.s + 6, lat: kart.lat, owner: kart.idx, speed: 118, life: 7 });
    if (kart.isPlayer) { sfx.comet(); banner(state, 'COMET AWAY!'); }
  }
}

function hitKart(state, kart, byPlayer) {
  if (kart.shieldT > 0) {
    kart.shieldT = 0;
    spawnParticles(state, kart.x, kart.y, 16, { colors: ['#59c2ff', '#dff4ff'], z: 1.4 });
    if (kart.isPlayer) banner(state, 'SHIELD SAVED YOU!');
    return;
  }
  kart.spinT = 1.15; kart.boostT = 0; kart.driftCharge = 0;
  spawnParticles(state, kart.x, kart.y, 18, { colors: ['#ffd93b', '#fff3d6', '#ff8c42'], z: 1.6 });
  if (kart.isPlayer) { sfx.spin(); state.shake = 0.55; banner(state, 'SPUN OUT!'); }
  else if (byPlayer) banner(state, `${kart.name} SPUN OUT!`);
}

function updateProgress(state, kart) {
  const near = track.nearest(kart.x, kart.y, kart.nearIdx);
  kart.nearIdx = near.idx; kart.lat = near.lat;
  let delta = near.s - kart.s;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  kart.s = near.s;
  kart.progress += clamp(delta, -4, 4);
  kart.offTrack = Math.abs(near.lat) > HALF_WIDTH;

  const lapNow = clamp(Math.floor(kart.progress / track.length) + 1, 1, TOTAL_LAPS);
  if (lapNow > kart.lap && !kart.finished) {
    const lapTime = state.raceTime - kart.lapStart;
    kart.lastLap = lapTime;
    if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
    kart.lapStart = state.raceTime;
    kart.lap = lapNow;
    if (kart.isPlayer) {
      if (lapNow === TOTAL_LAPS) { banner(state, 'FINAL LAP!', 'Bring it home!'); sfx.lap(true); }
      else { banner(state, `LAP ${lapNow} / ${TOTAL_LAPS}`); sfx.lap(false); }
    }
  }
  if (!kart.finished && kart.progress >= TOTAL_LAPS * track.length - 2) {
    kart.finished = true; kart.finishTime = state.raceTime;
    if (kart.isPlayer) finishRace(state);
  }
}

function finishRace(state) {
  state.screen = 'finish';
  const p = player(state);
  updatePlaces(state);
  state.results = [...state.karts].sort((a, b) => placeKey(b) - placeKey(a)).map((k) => ({
    name: k.name, paint: k.paint, isPlayer: k.isPlayer,
    time: k.finishTime ?? state.raceTime + Math.max(0, (TOTAL_LAPS * track.length - k.progress)) / 55,
    bestLap: k.bestLap,
  }));
  sfx.finish();
  spawnParticles(state, p.x, p.y, 90, {
    colors: ['#ff5d8f', '#ffd93b', '#2ec4b6', '#5b8cff', '#c77dff'], z: 3, vz: 16, life: 1.8, size: 0.5, spread: 14,
  });
}

function placeKey(k) { return k.finished ? 1e9 - (k.finishTime ?? 0) : k.progress; }
export function updatePlaces(state) {
  const sorted = [...state.karts].sort((a, b) => placeKey(b) - placeKey(a));
  sorted.forEach((k, i) => { k.place = i + 1; });
  return sorted;
}

function driveAI(state, kart, dt) {
  const p = player(state);
  const look = 17 + kart.speed * 0.42;
  let targetLat = clamp(kart.offsetBase * 0.7 + Math.sin(state.time * 0.3 + kart.offsetPhase) * 4.2, -8, 8);
  if (Math.abs(kart.lat) > 10.5) targetLat = 0;
  const c = track.sampleAt(kart.s + look);
  const tx = c.x + c.nx * targetLat, ty = c.y + c.ny * targetLat;
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = angleWrap(want - kart.heading);
  const turnRate = 2.35 * kart.aggression;
  kart.heading += clamp(diff, -turnRate * dt, turnRate * dt);
  kart.steerVis = clamp(diff * 2.2, -1, 1);
  kart.drifting = Math.abs(diff) > 0.42 && kart.speed > 46 ? Math.sign(diff) : 0;

  let top = MAX_SPEED * kart.skill;
  const bend = track.curvatureAt(kart.s + 30);
  top *= clamp(1.2 - bend * 0.52, 0.64, 1);
  // Gentle rubber-banding keeps the pack — and the screenshots — lively.
  const gap = kart.progress - p.progress;
  if (gap > 170) top *= 0.94; else if (gap < -170) top *= 1.065;
  if (kart.offTrack) top = Math.min(top, 45);
  if (kart.boostT > 0) top = MAX_SPEED * 1.38;
  // Don't ram the kart ahead.
  for (const other of state.karts) {
    if (other === kart) continue;
    const dProg = other.progress - kart.progress;
    if (dProg > 0 && dProg < 13 && Math.abs(other.lat - kart.lat) < 4.5) top = Math.min(top, other.speed + 6);
  }
  const accel = kart.speed < top ? 42 : -60;
  kart.speed = clamp(kart.speed + accel * dt, 0, MAX_SPEED * 1.45);
  kart.vx = Math.cos(kart.heading) * kart.speed;
  kart.vy = Math.sin(kart.heading) * kart.speed;

  if (kart.item) {
    kart.itemTimer -= dt;
    if (kart.itemTimer <= 0) useItem(state, kart);
  }
}

function drivePlayer(state, kart, input, dt) {
  const fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
  const fwdSpeed = kart.vx * fx + kart.vy * fy;
  kart.speed = fwdSpeed;
  const boosting = kart.boostT > 0;
  const top = (kart.offTrack && !boosting ? 38 : MAX_SPEED) * (boosting ? 1.42 : 1);

  if (input.up || boosting) {
    const power = boosting ? 62 : 46;
    if (fwdSpeed < top) { kart.vx += fx * power * dt; kart.vy += fy * power * dt; }
  }
  if (input.down) {
    if (fwdSpeed > 2) { kart.vx -= fx * 68 * dt; kart.vy -= fy * 68 * dt; }
    else if (fwdSpeed > -18) { kart.vx -= fx * 26 * dt; kart.vy -= fy * 26 * dt; }
  }
  const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  kart.steerVis = steer;
  const speedFrac = clamp(Math.abs(fwdSpeed) / MAX_SPEED, 0, 1);
  const wantDrift = input.drift && steer !== 0 && fwdSpeed > 34;
  if (wantDrift && !kart.drifting) kart.drifting = steer;
  if (!input.drift || fwdSpeed < 22) {
    if (kart.drifting && kart.driftCharge > 0.55) {
      kart.boostT = Math.max(kart.boostT, 0.55 + kart.driftCharge * 0.55);
      sfx.boost(); banner(state, 'DRIFT BOOST!');
      spawnParticles(state, kart.x, kart.y, 22, { colors: ['#59c2ff', '#c77dff', '#ffffff'], z: 0.8 });
    }
    kart.drifting = 0; kart.driftCharge = 0;
  }
  if (kart.drifting) {
    kart.driftCharge = clamp(kart.driftCharge + dt * 0.75, 0, 1.6);
    kart.heading += kart.drifting * 2.05 * dt * (0.55 + speedFrac * 0.6);
    if (state.rng() < 0.85) {
      spawnParticles(state, kart.x - fx * 2.4, kart.y - fy * 2.4, 2, {
        colors: kart.driftCharge > 0.55 ? ['#59c2ff', '#c77dff'] : ['#ffb347', '#ffd93b'],
        z: 0.35, vz: 3, life: 0.45, size: 0.42, spread: 5,
      });
    }
  } else {
    kart.heading += steer * 1.72 * dt * clamp(Math.abs(fwdSpeed) / 26, 0, 1) * (fwdSpeed < 0 ? -1 : 1);
  }
  // Grip: kill sideways velocity (less while drifting, so the kart slides).
  const rx = fy, ry = -fx;
  const latVel = kart.vx * rx + kart.vy * ry;
  const grip = kart.drifting ? 2.1 : 7.5;
  kart.vx -= rx * latVel * Math.min(1, grip * dt);
  kart.vy -= ry * latVel * Math.min(1, grip * dt);
  // Drag + rolling resistance.
  const dragK = kart.offTrack && !boosting ? 0.85 : 0.16;
  kart.vx -= kart.vx * dragK * dt; kart.vy -= kart.vy * dragK * dt;
  if (kart.offTrack && Math.abs(fwdSpeed) > 24 && state.rng() < 0.6) {
    spawnParticles(state, kart.x, kart.y, 2, { colors: ['#7ec850', '#c9a86a'], z: 0.3, vz: 5, life: 0.5, size: 0.4, spread: 4 });
  }
}

export function updateRace(state, input, dt) {
  if (state.frozen) return;
  state.time += dt;
  if (state.bannerT > 0) state.bannerT -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.6);
  if (state.placeFlashT > 0) state.placeFlashT -= dt;

  // Particles always breathe, even on title/finish screens.
  for (const pt of state.particles) {
    pt.life += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.z = Math.max(0, pt.z + pt.vz * dt); pt.vz -= pt.gravity * dt;
    pt.vx *= (1 - pt.drag * dt); pt.vy *= (1 - pt.drag * dt);
  }
  state.particles = state.particles.filter((pt) => pt.life < pt.maxLife);

  if (state.screen === 'countdown') {
    state.countdown -= dt;
    const shown = Math.ceil(state.countdown - 0.6);
    if (shown !== state.countShown && shown >= 0) {
      state.countShown = shown;
      sfx.count(shown === 0);
      if (shown === 0) banner(state, 'GO!', '3 laps — first across the line wins');
    }
    if (state.countdown <= 0.6) { state.screen = 'race'; state.karts.forEach((k) => { k.lapStart = 0; }); }
    return;
  }
  if (state.screen !== 'race' && state.screen !== 'finish') return;

  state.raceTime += dt;
  if (state.hintT > 0) state.hintT -= dt;

  for (const kart of state.karts) {
    if (kart.shieldT > 0) kart.shieldT -= dt;
    if (kart.boostT > 0) {
      kart.boostT -= dt;
      if (state.rng() < 0.9) {
        const fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
        spawnParticles(state, kart.x - fx * 3, kart.y - fy * 3, 2, {
          colors: ['#ff7847', '#ffd93b', '#fff3d6'], z: 0.55, vz: 1.5, life: 0.34, size: 0.62, spread: 2.4,
          vx: -fx * 16, vy: -fy * 16,
        });
      }
    }
    if (kart.spinT > 0) {
      kart.spinT -= dt; kart.spinAngle += dt * 11;
      kart.vx *= (1 - 2.6 * dt); kart.vy *= (1 - 2.6 * dt);
      kart.speed *= (1 - 2.6 * dt);
    } else if (state.screen === 'race' || !kart.isPlayer) {
      if (kart.isPlayer) drivePlayer(state, kart, input, dt);
      else driveAI(state, kart, dt);
    }
    kart.x += kart.vx * dt; kart.y += kart.vy * dt;
    if (!kart.isPlayer) kart.speed = Math.hypot(kart.vx, kart.vy);
    updateProgress(state, kart);
  }

  // Kart-to-kart bumps.
  for (let i = 0; i < state.karts.length; i++) for (let j = i + 1; j < state.karts.length; j++) {
    const a = state.karts[i], b = state.karts[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    const min = KART_RADIUS * 2;
    if (d > 0.01 && d < min) {
      const push = (min - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
      const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (rel < 0) {
        a.vx += ux * rel * 0.42; a.vy += uy * rel * 0.42;
        b.vx -= ux * rel * 0.42; b.vy -= uy * rel * 0.42;
        if ((a.isPlayer || b.isPlayer) && Math.abs(rel) > 7) { sfx.bump(); state.shake = Math.max(state.shake, 0.3); }
        spawnParticles(state, (a.x + b.x) / 2, (a.y + b.y) / 2, 6, { colors: ['#ffffff', '#ffd93b'], z: 0.8, life: 0.4 });
      }
    }
  }

  // Item crates.
  for (const crate of state.crates) {
    if (!crate.active) { crate.respawn -= dt; if (crate.respawn <= 0) crate.active = true; continue; }
    for (const kart of state.karts) {
      if (kart.item || kart.finished) continue;
      if (Math.hypot(kart.x - crate.x, kart.y - crate.y) < 4.6) {
        crate.active = false; crate.respawn = 10;
        kart.item = rollItem(state, kart);
        kart.itemTimer = 1.2 + state.rng() * 3.2;
        spawnParticles(state, crate.x, crate.y, 16, { colors: ['#ffb7d5', '#ffd93b', '#ffffff'], z: 1.8, vz: 8 });
        if (kart.isPlayer) { sfx.pickup(); banner(state, 'GOT AN ITEM!', 'Press SPACE to use it'); }
        break;
      }
    }
  }

  // Peel traps.
  for (const peel of state.peels) {
    peel.life -= dt;
    for (const kart of state.karts) {
      if (kart.spinT > 0 || kart.finished) continue;
      if (kart.idx === peel.owner && state.time - peel.born < 1.2) continue;
      if (Math.hypot(kart.x - peel.x, kart.y - peel.y) < 3.4) {
        peel.life = 0;
        hitKart(state, kart, peel.owner === 0);
        break;
      }
    }
  }
  state.peels = state.peels.filter((p) => p.life > 0);

  // Comets home along the centreline toward the kart ahead of their owner.
  for (const comet of state.comets) {
    comet.life -= dt; comet.s += comet.speed * dt;
    const c = track.sampleAt(comet.s);
    comet.x = c.x + c.nx * comet.lat; comet.y = c.y + c.ny * comet.lat;
    spawnParticles(state, comet.x, comet.y, 2, { colors: ['#c77dff', '#ecd9ff'], z: 1.5, vz: 1, life: 0.4, size: 0.55, spread: 2 });
    for (const kart of state.karts) {
      if (kart.idx === comet.owner || kart.spinT > 0 || kart.finished) continue;
      let ds = kart.s - (comet.s % track.length);
      if (ds > track.length / 2) ds -= track.length;
      if (ds < -track.length / 2) ds += track.length;
      if (Math.abs(ds) < 14) comet.lat += clamp(kart.lat - comet.lat, -30 * dt, 30 * dt);
      if (Math.hypot(kart.x - comet.x, kart.y - comet.y) < 4.2) {
        comet.life = 0;
        hitKart(state, kart, comet.owner === 0);
        break;
      }
    }
  }
  state.comets = state.comets.filter((c) => c.life > 0);

  const before = state.playerPlace;
  updatePlaces(state);
  state.playerPlace = player(state).place;
  if (state.screen === 'race' && state.playerPlace !== before) state.placeFlashT = 0.9;
}

export function formatTime(t) {
  if (t == null || !isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
