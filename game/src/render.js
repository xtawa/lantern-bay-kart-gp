// All drawing: sunset harbour sky, projected track ribbon, karts, scenery,
// HUD, title and results. Pure canvas, no images — every pixel is code.
import { W, H, HALF_WIDTH, TOTAL_LAPS, ITEMS, ORDINALS } from './config.js';
import { track } from './track.js';
import { clamp, lerp, angleWrap, makeRng } from './random.js';
import { player, formatTime } from './world.js';

const HORIZON = 302;
const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

export function makeScenery(seed = 7) {
  const rng = makeRng(seed);
  const trees = [], flowers = [], rocks = [];
  for (let i = 0; i < 150; i++) {
    const s = rng() * track.length;
    const side = rng() < 0.5 ? -1 : 1;
    const lat = side * (HALF_WIDTH + 9 + rng() * 85);
    const c = track.sampleAt(s);
    trees.push({ x: c.x + c.nx * lat, y: c.y + c.ny * lat, size: 5 + rng() * 6, blossom: rng() < 0.34, hue: rng() });
  }
  for (let i = 0; i < 260; i++) {
    const s = rng() * track.length;
    const side = rng() < 0.5 ? -1 : 1;
    const lat = side * (HALF_WIDTH + 4.5 + rng() * 46);
    const c = track.sampleAt(s);
    flowers.push({ x: c.x + c.nx * lat, y: c.y + c.ny * lat, color: ['#ffb7d5', '#ffd93b', '#ffffff', '#ff8c42'][(rng() * 4) | 0] });
  }
  for (let i = 0; i < 46; i++) {
    const s = rng() * track.length;
    const side = rng() < 0.5 ? -1 : 1;
    const lat = side * (HALF_WIDTH + 6 + rng() * 60);
    const c = track.sampleAt(s);
    rocks.push({ x: c.x + c.nx * lat, y: c.y + c.ny * lat, size: 1.6 + rng() * 3.2 });
  }
  const stars = Array.from({ length: 110 }, () => ({ x: rng() * W, y: rng() * 190, r: 0.6 + rng() * 1.5, tw: rng() * 6.28 }));
  const clouds = Array.from({ length: 9 }, (_, i) => ({ x: rng() * (W + 400) - 200, y: 36 + rng() * 150, s: 0.7 + rng() * 1.3, drift: 2 + rng() * 4, i }));
  const ridge = (base, amp, seedOff) => Array.from({ length: 65 }, (_, i) =>
    base - Math.abs(Math.sin(i * 0.55 + seedOff)) * amp - Math.sin(i * 1.7 + seedOff * 2) * amp * 0.3);
  return {
    trees, flowers, rocks, stars, clouds,
    ridgeFar: ridge(HORIZON - 6, 74, 1.3), ridgeNear: ridge(HORIZON + 2, 44, 4.1),
    lighthouse: { x: -655, y: -285 },
  };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function makeCamera(state, dt) {
  const p = player(state);
  if (state.camHeading == null) state.camHeading = p.heading;
  const diff = angleWrap(p.heading - state.camHeading);
  state.camHeading += diff * Math.min(1, (state.frozen ? 1 : 5.2) * Math.max(dt, state.frozen ? 1 : 0));
  const h = state.camHeading;
  const fx = Math.cos(h), fy = Math.sin(h);
  const shakeX = state.shake ? (Math.sin(state.time * 71) * state.shake * 7) : 0;
  const shakeY = state.shake ? (Math.cos(state.time * 83) * state.shake * 5) : 0;
  const boostZoom = p.boostT > 0 ? 1.055 : 1;
  const wide = state.screen === 'title' || state.screen === 'countdown';
  const dist = wide ? 47 : 34;
  return {
    x: p.x - fx * dist, y: p.y - fy * dist, height: wide ? 17.5 : 13.5, fx, fy, rx: fy, ry: -fx,
    focal: 905 * boostZoom, heading: h, shakeX, shakeY,
  };
}

function project(cam, x, y, z = 0) {
  const dx = x - cam.x, dy = y - cam.y;
  const depth = dx * cam.fx + dy * cam.fy;
  const side = dx * cam.rx + dy * cam.ry;
  const d = Math.max(depth, 0.1);
  return {
    x: W / 2 + (side / d) * cam.focal + cam.shakeX,
    y: HORIZON + ((cam.height - z) / d) * cam.focal + cam.shakeY,
    z: depth, scale: cam.focal / d,
  };
}

function quad(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

function drawSky(ctx, state, cam, scenery) {
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON + 30);
  g.addColorStop(0, '#1b1440'); g.addColorStop(0.42, '#4a2566');
  g.addColorStop(0.72, '#b23a6d'); g.addColorStop(0.92, '#ff7e5f'); g.addColorStop(1, '#ffc46b');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, HORIZON + 30);
  for (const st of scenery.stars) {
    ctx.globalAlpha = clamp(0.75 - st.y / 220, 0, 0.8) * (0.7 + 0.3 * Math.sin(state.time * 2 + st.tw));
    ctx.fillStyle = '#fff6e0';
    ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Setting sun, parallaxed against camera heading (it sits over the harbour, west).
  const sunOff = angleWrap(cam.heading - Math.PI) * 460;
  const sunX = W / 2 - sunOff, sunY = HORIZON - 34;
  if (sunX > -180 && sunX < W + 180) {
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
    glow.addColorStop(0, 'rgba(255,214,140,0.95)'); glow.addColorStop(0.35, 'rgba(255,150,90,0.45)');
    glow.addColorStop(1, 'rgba(255,120,90,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = '#ffe3a3';
    ctx.beginPath(); ctx.arc(sunX, sunY, 44, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,126,95,0.55)';
    ctx.beginPath(); ctx.arc(sunX, sunY + 16, 44, 0.15 * Math.PI, 0.85 * Math.PI); ctx.fill();
  }
  // Clouds, pink-lit from below.
  for (const cl of scenery.clouds) {
    let cx = (cl.x + state.time * cl.drift - angleWrap(cam.heading) * 130) % (W + 460);
    if (cx < -230) cx += W + 460;
    ctx.fillStyle = 'rgba(74,37,102,0.72)';
    for (const [ox, oy, r] of [[0, 0, 34], [36, 6, 26], [-38, 8, 24], [12, -14, 26]]) {
      ctx.beginPath(); ctx.arc(cx + ox * cl.s, cl.y + oy * cl.s, r * cl.s, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,150,140,0.32)';
    ctx.beginPath(); ctx.ellipse(cx, cl.y + 15 * cl.s, 40 * cl.s, 7 * cl.s, 0, 0, 6.29); ctx.fill();
  }
  // Mountain ridges.
  const drawRidge = (ridge, color, par) => {
    const off = ((angleWrap(cam.heading) * par) % 40 + 40) % 40;
    ctx.beginPath(); ctx.moveTo(-40, HORIZON + 4);
    for (let i = 0; i < ridge.length; i++) ctx.lineTo(i * 22 - 40 - off, ridge[i]);
    ctx.lineTo(W + 40, HORIZON + 4); ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
  };
  drawRidge(scenery.ridgeFar, 'rgba(58,32,92,0.85)', 60);
  drawRidge(scenery.ridgeNear, 'rgba(36,24,70,0.95)', 110);
  // Harbour water band + ground.
  const sea = ctx.createLinearGradient(0, HORIZON, 0, HORIZON + 44);
  sea.addColorStop(0, '#ff9e6b'); sea.addColorStop(0.4, '#7a4a8c'); sea.addColorStop(1, '#2c3e70');
  ctx.fillStyle = sea; ctx.fillRect(0, HORIZON, W, 46);
  ctx.strokeStyle = 'rgba(255,220,170,0.5)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 26; i++) {
    const sx = ((i * 173 + Math.sin(state.time * 1.4 + i) * 22) % W + W) % W;
    const sy = HORIZON + 5 + (i % 5) * 8;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 18 + (i % 4) * 9, sy); ctx.stroke();
  }
  const ground = ctx.createLinearGradient(0, HORIZON + 30, 0, H);
  ground.addColorStop(0, '#1e5c4a'); ground.addColorStop(0.35, '#247a52'); ground.addColorStop(1, '#2f9e5f');
  ctx.fillStyle = ground; ctx.fillRect(0, HORIZON + 34, W, H - HORIZON);
}

function ribbonQuad(ctx, cam, s0, s1, lat0, lat1, fill) {
  const a = track.sampleAt(s0), b = track.sampleAt(s1);
  quad(ctx, [
    project(cam, a.x + a.nx * lat0, a.y + a.ny * lat0),
    project(cam, a.x + a.nx * lat1, a.y + a.ny * lat1),
    project(cam, b.x + b.nx * lat1, b.y + b.ny * lat1),
    project(cam, b.x + b.nx * lat0, b.y + b.ny * lat0),
  ], fill);
}

function drawTrack(ctx, state, cam) {
  const p = player(state);
  const step = 6, from = p.s - 20, to = p.s + 440;
  for (let s = to; s > from; s -= step) {
    const s0 = s - step, s1 = s;
    const seg = Math.floor(((s0 % track.length) + track.length) % track.length / 12);
    const curb = seg % 2 === 0 ? '#e63b2e' : '#fff6ec';
    ribbonQuad(ctx, cam, s0, s1, HALF_WIDTH, HALF_WIDTH + 3.6, curb);
    ribbonQuad(ctx, cam, s0, s1, -HALF_WIDTH - 3.6, -HALF_WIDTH, curb);
    ribbonQuad(ctx, cam, s0, s1, -HALF_WIDTH, HALF_WIDTH, Math.floor(seg / 2) % 2 === 0 ? '#3d4356' : '#434a61');
    ribbonQuad(ctx, cam, s0, s1, HALF_WIDTH - 0.85, HALF_WIDTH, 'rgba(255,246,236,0.9)');
    ribbonQuad(ctx, cam, s0, s1, -HALF_WIDTH, -HALF_WIDTH + 0.85, 'rgba(255,246,236,0.9)');
    if (seg % 3 === 0) ribbonQuad(ctx, cam, s0, s1, -0.5, 0.5, 'rgba(255,217,59,0.75)');
    // Start/finish chequers where the segment crosses s ≡ 0.
    const m0 = ((s0 % track.length) + track.length) % track.length;
    if (m0 > track.length - step - 1 || m0 < 1) {
      const cols = 10, cw = (HALF_WIDTH * 2) / cols;
      for (let i = 0; i < cols; i++) for (let j = 0; j < 2; j++) {
        ribbonQuad(ctx, cam, s0 + j * step / 2, s0 + (j + 1) * step / 2,
          -HALF_WIDTH + i * cw, -HALF_WIDTH + (i + 1) * cw,
          (i + j) % 2 === 0 ? '#14141c' : '#fff6ec');
      }
    }
  }
}

export function drawKart(ctx, sx, sy, scale, kart, time, opts = {}) {
  const w = 4.9 * scale, h = 3.5 * scale;
  ctx.save();
  ctx.translate(sx, sy);
  if (kart.spinT > 0) ctx.rotate(Math.sin(kart.spinAngle) * 0.5);
  else ctx.rotate((kart.drifting || 0) * 0.09 + (kart.steerVis || 0) * 0.035);
  const bob = Math.abs(kart.speed || 0) > 4 ? Math.sin(time * 26 + kart.idx * 2) * scale * 0.045 : 0;
  ctx.translate(0, bob);
  // Shadow.
  ctx.fillStyle = 'rgba(10,16,30,0.38)';
  ctx.beginPath(); ctx.ellipse(0, h * 0.06, w * 0.58, h * 0.15, 0, 0, 6.29); ctx.fill();
  // Boost flames.
  if (kart.boostT > 0) {
    for (const side of [-1, 1]) {
      const fl = (0.55 + 0.3 * Math.sin(time * 42 + side)) * scale;
      const fg = ctx.createLinearGradient(0, 0, 0, fl * 2.4);
      fg.addColorStop(0, '#fff3d6'); fg.addColorStop(0.4, '#ff9a3d'); fg.addColorStop(1, 'rgba(230,59,46,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(side * w * 0.17 - scale * 0.34, -h * 0.1);
      ctx.lineTo(side * w * 0.17 + scale * 0.34, -h * 0.1);
      ctx.lineTo(side * w * 0.17, fl * 2.2);
      ctx.closePath(); ctx.fill();
    }
  }
  // Rear tyres.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#171a24';
    rr(ctx, side * w * 0.5 - w * 0.14, -h * 0.52, w * 0.28, h * 0.56, w * 0.09); ctx.fill();
    ctx.fillStyle = '#2c3142';
    rr(ctx, side * w * 0.5 - w * 0.09, -h * 0.46, w * 0.18, h * 0.44, w * 0.06); ctx.fill();
    ctx.fillStyle = '#cfd6e8';
    ctx.beginPath(); ctx.arc(side * w * 0.5, -h * 0.24, w * 0.055, 0, 6.29); ctx.fill();
    // Front tyres peeking out.
    ctx.fillStyle = '#171a24';
    rr(ctx, side * w * 0.44 - w * 0.08, -h * 0.86, w * 0.16, h * 0.3, w * 0.05); ctx.fill();
  }
  // Body shell.
  const bodyG = ctx.createLinearGradient(0, -h, 0, 0);
  bodyG.addColorStop(0, kart.paint); bodyG.addColorStop(1, kart.accent);
  ctx.fillStyle = bodyG;
  ctx.beginPath();
  ctx.moveTo(-w * 0.46, -h * 0.06);
  ctx.quadraticCurveTo(-w * 0.5, -h * 0.62, -w * 0.3, -h * 0.78);
  ctx.lineTo(w * 0.3, -h * 0.78);
  ctx.quadraticCurveTo(w * 0.5, -h * 0.62, w * 0.46, -h * 0.06);
  ctx.quadraticCurveTo(0, h * 0.05, -w * 0.46, -h * 0.06);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath(); ctx.ellipse(-w * 0.18, -h * 0.66, w * 0.2, h * 0.09, -0.35, 0, 6.29); ctx.fill();
  // Number plate + exhausts.
  ctx.fillStyle = '#fff6ec';
  rr(ctx, -w * 0.17, -h * 0.52, w * 0.34, h * 0.34, w * 0.05); ctx.fill();
  ctx.fillStyle = '#23263a';
  ctx.font = `900 ${Math.max(9, h * 0.3)}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.idx + 1), 0, -h * 0.34);
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#8b93a8';
    ctx.beginPath(); ctx.arc(side * w * 0.17, -h * 0.1, scale * 0.3, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#23263a';
    ctx.beginPath(); ctx.arc(side * w * 0.17, -h * 0.1, scale * 0.17, 0, 6.29); ctx.fill();
  }
  // Seat, driver, arms.
  ctx.fillStyle = '#23263a';
  rr(ctx, -w * 0.24, -h * 1.02, w * 0.48, h * 0.42, w * 0.09); ctx.fill();
  ctx.fillStyle = kart.accent;
  rr(ctx, -w * 0.2, -h * 1.12, w * 0.4, h * 0.44, w * 0.12); ctx.fill();
  ctx.strokeStyle = kart.accent; ctx.lineWidth = Math.max(2, scale * 0.42); ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.19, -h * 1.02);
    ctx.quadraticCurveTo(side * w * 0.34, -h * 0.92, side * w * 0.24, -h * 0.8);
    ctx.stroke();
  }
  // Spoiler.
  ctx.fillStyle = '#23263a';
  rr(ctx, -w * 0.3, -h * 0.98, w * 0.07, h * 0.3, 3); ctx.fill();
  rr(ctx, w * 0.23, -h * 0.98, w * 0.07, h * 0.3, 3); ctx.fill();
  ctx.fillStyle = kart.accent;
  rr(ctx, -w * 0.52, -h * 1.12, w * 1.04, h * 0.17, w * 0.05); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  rr(ctx, -w * 0.52, -h * 1.12, w * 1.04, h * 0.06, w * 0.03); ctx.fill();
  // Helmet.
  const hy = -h * 1.34, hr = w * 0.21;
  const helmG = ctx.createRadialGradient(-hr * 0.35, hy - hr * 0.4, hr * 0.2, 0, hy, hr * 1.25);
  helmG.addColorStop(0, '#ffffff'); helmG.addColorStop(0.45, kart.helmet); helmG.addColorStop(1, kart.paint);
  ctx.fillStyle = helmG;
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, 6.29); ctx.fill();
  ctx.fillStyle = kart.accent;
  ctx.beginPath(); ctx.ellipse(0, hy - hr * 0.22, hr * 0.2, hr * 0.8, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = kart.accent;
  ctx.beginPath(); ctx.ellipse(0, hy + hr * 0.78, hr * 0.72, hr * 0.24, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-hr * 0.42, hy - hr * 0.45, hr * 0.2, hr * 0.34, -0.5, 0, 6.29); ctx.fill();
  // Bubble shield.
  if (kart.shieldT > 0) {
    const pulse = 1 + Math.sin(time * 6) * 0.03;
    ctx.fillStyle = 'rgba(89,194,255,0.18)';
    ctx.strokeStyle = 'rgba(160,225,255,0.85)'; ctx.lineWidth = Math.max(1.6, scale * 0.14);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.72, w * 0.68 * pulse, h * 0.92 * pulse, 0, 0, 6.29);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.ellipse(-w * 0.3, -h * 1.14, w * 0.16, h * 0.3, -0.6, 0, 6.29); ctx.stroke();
  }
  ctx.restore();
  // Name tag / player marker (unrotated).
  if (opts.tag && scale > 5.5) {
    ctx.font = `800 ${clamp(scale * 1.05, 11, 19)}px ${FONT}`;
    const tw = ctx.measureText(kart.name).width + 18;
    const ty = sy - h * 1.78;
    ctx.fillStyle = kart.isPlayer ? 'rgba(255,207,63,0.95)' : 'rgba(20,16,46,0.72)';
    rr(ctx, sx - tw / 2, ty - 13, tw, 24, 12); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#23263a' : '#fff6ec';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(kart.name, sx, ty);
    if (kart.isPlayer) {
      const bounce = Math.sin(time * 5) * 4;
      ctx.fillStyle = '#ffcf3f';
      ctx.beginPath();
      ctx.moveTo(sx - 10, ty + 16 + bounce); ctx.lineTo(sx + 10, ty + 16 + bounce); ctx.lineTo(sx, ty + 30 + bounce);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawCrate(ctx, sx, sy, scale, crate, time) {
  const bob = Math.sin(time * 3 + crate.phase) * scale * 0.22;
  const s = scale * 1.55, cy = sy - scale * 2.1 + bob;
  ctx.fillStyle = 'rgba(10,16,30,0.3)';
  ctx.beginPath(); ctx.ellipse(sx, sy, s * 0.55, s * 0.16, 0, 0, 6.29); ctx.fill();
  const glow = ctx.createRadialGradient(sx, cy, 2, sx, cy, s * 1.5);
  glow.addColorStop(0, 'rgba(255,183,213,0.65)'); glow.addColorStop(1, 'rgba(255,183,213,0)');
  ctx.fillStyle = glow; ctx.fillRect(sx - s * 1.5, cy - s * 1.5, s * 3, s * 3);
  ctx.save(); ctx.translate(sx, cy); ctx.rotate(Math.sin(time * 2 + crate.phase) * 0.14);
  const g = ctx.createLinearGradient(0, -s, 0, s);
  g.addColorStop(0, '#ffe29a'); g.addColorStop(0.55, '#ff8fb5'); g.addColorStop(1, '#e6508f');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -s); ctx.lineTo(s * 0.82, -s * 0.28); ctx.lineTo(s * 0.62, s * 0.72);
  ctx.lineTo(0, s); ctx.lineTo(-s * 0.62, s * 0.72); ctx.lineTo(-s * 0.82, -s * 0.28);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,246,236,0.9)'; ctx.lineWidth = Math.max(1.4, scale * 0.16); ctx.stroke();
  ctx.fillStyle = '#fff6ec';
  ctx.font = `900 ${s * 1.05}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, s * 0.04);
  ctx.restore();
}

function drawTree(ctx, sx, sy, scale, tree) {
  const hgt = tree.size * scale;
  ctx.fillStyle = 'rgba(10,16,30,0.3)';
  ctx.beginPath(); ctx.ellipse(sx, sy, hgt * 0.42, hgt * 0.1, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#4a2f28';
  rr(ctx, sx - scale * 0.32, sy - hgt * 0.55, scale * 0.64, hgt * 0.55, scale * 0.2); ctx.fill();
  const greens = ['#14532d', '#1c6b45', '#27875a'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    ctx.arc(sx + (i - 1) * hgt * 0.24, sy - hgt * (0.72 + i * 0.17), hgt * (0.42 - i * 0.07), 0, 6.29);
    ctx.fill();
  }
  if (tree.blossom) {
    ctx.fillStyle = 'rgba(255,183,213,0.9)';
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + tree.hue * 6;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * hgt * 0.34, sy - hgt * 0.85 + Math.sin(a) * hgt * 0.26, Math.max(1.4, scale * 0.3), 0, 6.29);
      ctx.fill();
    }
  }
}

function drawLanternPole(ctx, sx, sy, scale, side, time, phase) {
  const hgt = 11 * scale;
  ctx.strokeStyle = '#23263a'; ctx.lineWidth = Math.max(1.6, scale * 0.34); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - hgt); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx, sy - hgt); ctx.lineTo(sx - side * scale * 2.6, sy - hgt - scale * 0.5); ctx.stroke();
  const lx = sx - side * scale * 2.6, ly = sy - hgt + scale * 0.9 + Math.sin(time * 2 + phase) * scale * 0.12;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, scale * 3.4);
  glow.addColorStop(0, 'rgba(255,190,90,0.8)'); glow.addColorStop(1, 'rgba(255,150,70,0)');
  ctx.fillStyle = glow; ctx.fillRect(lx - scale * 3.4, ly - scale * 3.4, scale * 6.8, scale * 6.8);
  ctx.fillStyle = '#ff9a3d';
  ctx.beginPath(); ctx.ellipse(lx, ly, scale * 0.95, scale * 1.25, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffd93b';
  ctx.beginPath(); ctx.ellipse(lx, ly, scale * 0.55, scale * 0.85, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#7a2e0e';
  rr(ctx, lx - scale * 0.4, ly - scale * 1.45, scale * 0.8, scale * 0.32, 2); ctx.fill();
}

function drawGantry(ctx, cam, state) {
  const c = track.sampleAt(0);
  const left = project(cam, c.x - c.nx * 20, c.y - c.ny * 20);
  const right = project(cam, c.x + c.nx * 20, c.y + c.ny * 20);
  if (left.z < 4 || left.z > 480) return;
  const lt = project(cam, c.x - c.nx * 20, c.y - c.ny * 20, 15);
  const rt = project(cam, c.x + c.nx * 20, c.y + c.ny * 20, 15);
  const scale = left.scale;
  ctx.strokeStyle = '#23263a'; ctx.lineWidth = Math.max(3, scale * 0.9); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(left.x, left.y); ctx.lineTo(lt.x, lt.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(right.x, right.y); ctx.lineTo(rt.x, rt.y); ctx.stroke();
  // Banner.
  const bl = project(cam, c.x - c.nx * 20, c.y - c.ny * 20, 11.4);
  const br = project(cam, c.x + c.nx * 20, c.y + c.ny * 20, 11.4);
  quad(ctx, [lt, rt, br, bl], '#1d2f7a');
  ctx.strokeStyle = '#ffcf3f'; ctx.lineWidth = Math.max(2, scale * 0.22);
  ctx.beginPath(); ctx.moveTo(lt.x, lt.y); ctx.lineTo(rt.x, rt.y); ctx.stroke();
  const mx = (lt.x + rt.x) / 2, my = (lt.y + bl.y) / 2;
  ctx.fillStyle = '#fff6ec';
  ctx.font = `900 ${clamp(scale * 2.5, 13, 54)}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (scale > 6) ctx.fillText('🏮 LANTERN BAY GP 🏮', mx, my);
  // String of lanterns sagging under the banner.
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, lat = lerp(-19, 19, t);
    const sag = 10.6 - Math.sin(t * Math.PI) * 1.7;
    const pt = project(cam, c.x + c.nx * lat, c.y + c.ny * lat, sag);
    const colors = ['#ff5d8f', '#ffd93b', '#2ec4b6', '#ff8c42'];
    ctx.fillStyle = colors[i % 4];
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y, Math.max(2, pt.scale * 0.55), Math.max(2.6, pt.scale * 0.75), 0, 0, 6.29); ctx.fill();
  }
}

function drawGrandstand(ctx, cam) {
  const c = track.sampleAt(165);
  const base = project(cam, c.x - c.nx * 46, c.y - c.ny * 46);
  if (base.z < 6 || base.z > 520) return;
  const s = base.scale, w = 46 * s, h = 15 * s;
  ctx.fillStyle = '#2a2f4a';
  rr(ctx, base.x - w / 2, base.y - h, w, h, 4); ctx.fill();
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 30; i++) {
      const colors = ['#ff5d8f', '#ffd93b', '#2ec4b6', '#5b8cff', '#fff6ec', '#ff8c42'];
      ctx.fillStyle = colors[(i * 7 + row * 3) % 6];
      ctx.beginPath();
      ctx.arc(base.x - w / 2 + (i + 0.5) * w / 30, base.y - h * (0.18 + row * 0.19), Math.max(1.2, s * 0.5), 0, 6.29);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#e63b2e';
  ctx.beginPath();
  ctx.moveTo(base.x - w * 0.56, base.y - h); ctx.lineTo(base.x, base.y - h * 1.34); ctx.lineTo(base.x + w * 0.56, base.y - h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff6ec';
  ctx.font = `900 ${clamp(s * 2.2, 10, 40)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (s > 5) ctx.fillText('LANTERN BAY', base.x, base.y - h * 1.08);
}

function drawLighthouse(ctx, cam, scenery, time) {
  const pt = project(cam, scenery.lighthouse.x, scenery.lighthouse.y);
  if (pt.z < 10 || pt.z > 1400 || pt.x < -200 || pt.x > W + 200) return;
  const s = clamp(pt.scale, 0.8, 9), h = 34 * s, w = 7 * s;
  // Rotating beam.
  const beamA = Math.sin(time * 0.45) * 0.7;
  ctx.save(); ctx.translate(pt.x, pt.y - h);
  ctx.rotate(beamA);
  const beam = ctx.createLinearGradient(0, 0, 190 * s, 0);
  beam.addColorStop(0, 'rgba(255,236,170,0.5)'); beam.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = beam;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(190 * s, -16 * s); ctx.lineTo(190 * s, 16 * s); ctx.closePath(); ctx.fill();
  ctx.restore();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#fff6ec' : '#e63b2e';
    const y0 = pt.y - (h / 5) * i, y1 = pt.y - (h / 5) * (i + 1);
    const w0 = w * (1 - i * 0.09), w1 = w * (1 - (i + 1) * 0.09);
    quad(ctx, [
      { x: pt.x - w0 / 2, y: y0 }, { x: pt.x + w0 / 2, y: y0 },
      { x: pt.x + w1 / 2, y: y1 }, { x: pt.x - w1 / 2, y: y1 },
    ], ctx.fillStyle);
  }
  ctx.fillStyle = '#23263a';
  rr(ctx, pt.x - w * 0.36, pt.y - h - 4.4 * s, w * 0.72, 4.4 * s, 3); ctx.fill();
  ctx.fillStyle = '#ffe9a3';
  ctx.beginPath(); ctx.arc(pt.x, pt.y - h - 2.2 * s, 1.7 * s, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#3a3f58';
  ctx.beginPath(); ctx.ellipse(pt.x, pt.y + 2, w * 1.15, 3.2 * s, 0, 0, 6.29); ctx.fill();
}

function drawWorld(ctx, state, cam, scenery) {
  const p = player(state);
  const drawables = [];
  const add = (x, y, fn, zOff = 0) => {
    const pt = project(cam, x, y);
    if (pt.z > 3.5 && pt.z < 560 && pt.x > -260 && pt.x < W + 260) {
      drawables.push({ z: pt.z + zOff, fn: () => fn(pt) });
    }
  };
  // Flowers and rocks hug the ground — draw them with the ribbon pass order.
  for (const f of scenery.flowers) {
    if (Math.hypot(f.x - p.x, f.y - p.y) > 300) continue;
    add(f.x, f.y, (pt) => {
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y - pt.scale * 0.32, Math.max(1.3, pt.scale * 0.3), 0, 6.29); ctx.fill();
    }, 2);
  }
  for (const r of scenery.rocks) {
    if (Math.hypot(r.x - p.x, r.y - p.y) > 380) continue;
    add(r.x, r.y, (pt) => {
      ctx.fillStyle = '#5a6076';
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y - r.size * pt.scale * 0.3, r.size * pt.scale * 0.7, r.size * pt.scale * 0.42, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#7c84a0';
      ctx.beginPath(); ctx.ellipse(pt.x - r.size * pt.scale * 0.2, pt.y - r.size * pt.scale * 0.5, r.size * pt.scale * 0.4, r.size * pt.scale * 0.26, 0, 0, 6.29); ctx.fill();
    });
  }
  for (const t of scenery.trees) {
    if (Math.hypot(t.x - p.x, t.y - p.y) > 470) continue;
    add(t.x, t.y, (pt) => drawTree(ctx, pt.x, pt.y, pt.scale, t));
  }
  // Lantern poles along the circuit.
  const poleEvery = 88;
  const firstPole = Math.floor((p.s - 60) / poleEvery) * poleEvery;
  for (let s = firstPole; s < p.s + 460; s += poleEvery) {
    const side = Math.round(s / poleEvery) % 2 === 0 ? 1 : -1;
    const c = track.sampleAt(s);
    const x = c.x + c.nx * side * (HALF_WIDTH + 6.5), y = c.y + c.ny * side * (HALF_WIDTH + 6.5);
    add(x, y, (pt) => drawLanternPole(ctx, pt.x, pt.y, pt.scale, side, state.time, s * 0.05));
  }
  for (const crate of state.crates) {
    if (!crate.active) continue;
    add(crate.x, crate.y, (pt) => drawCrate(ctx, pt.x, pt.y, pt.scale, crate, state.time));
  }
  for (const peel of state.peels) {
    add(peel.x, peel.y, (pt) => {
      const s = pt.scale;
      ctx.fillStyle = 'rgba(10,16,30,0.3)';
      ctx.beginPath(); ctx.ellipse(pt.x, pt.y, s * 1.5, s * 0.42, 0, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#ffd93b'; ctx.lineWidth = Math.max(2, s * 0.55); ctx.lineCap = 'round';
      for (const a of [-0.9, 0, 0.9]) {
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y - s * 0.4);
        ctx.quadraticCurveTo(pt.x + Math.sin(a) * s * 1.7, pt.y - s * 1.5, pt.x + Math.sin(a) * s * 2.1, pt.y - s * 0.2);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath(); ctx.arc(pt.x, pt.y - s * 0.55, Math.max(1.6, s * 0.42), 0, 6.29); ctx.fill();
    });
  }
  for (const comet of state.comets) {
    if (comet.x == null) continue;
    add(comet.x, comet.y, (pt) => {
      const s = pt.scale;
      const glow = ctx.createRadialGradient(pt.x, pt.y - s * 1.5, 1, pt.x, pt.y - s * 1.5, s * 3);
      glow.addColorStop(0, 'rgba(220,180,255,0.95)'); glow.addColorStop(1, 'rgba(150,80,255,0)');
      ctx.fillStyle = glow; ctx.fillRect(pt.x - s * 3, pt.y - s * 4.5, s * 6, s * 6);
      ctx.fillStyle = '#f3e8ff';
      ctx.beginPath(); ctx.arc(pt.x, pt.y - s * 1.5, s * 0.95, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#c77dff';
      ctx.beginPath(); ctx.arc(pt.x, pt.y - s * 1.5, s * 0.55, 0, 6.29); ctx.fill();
    });
  }
  for (const kart of state.karts) {
    add(kart.x, kart.y, (pt) => drawKart(ctx, pt.x, pt.y, pt.scale, kart, state.time, { tag: true }), kart.isPlayer ? -0.5 : 0);
  }
  // Particles.
  for (const ptcl of state.particles) {
    const pt = project(cam, ptcl.x, ptcl.y, ptcl.z);
    if (pt.z < 3 || pt.z > 480) continue;
    drawables.push({
      z: pt.z - 0.2,
      fn: () => {
        ctx.globalAlpha = clamp(1 - ptcl.life / ptcl.maxLife, 0, 1);
        ctx.fillStyle = ptcl.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(1, ptcl.size * pt.scale * 0.5), 0, 6.29); ctx.fill();
        ctx.globalAlpha = 1;
      },
    });
  }
  drawables.sort((a, b) => b.z - a.z);
  for (const d of drawables) d.fn();
}

export function drawItemIcon(ctx, cx, cy, size, item) {
  const meta = ITEMS[item];
  ctx.save(); ctx.translate(cx, cy);
  if (item === 'turbo') {
    ctx.fillStyle = '#e63b2e';
    ctx.beginPath();
    ctx.moveTo(-size * 0.12, -size * 0.42);
    ctx.quadraticCurveTo(size * 0.52, -size * 0.3, size * 0.34, size * 0.34);
    ctx.quadraticCurveTo(size * 0.2, size * 0.58, -size * 0.05, size * 0.44);
    ctx.quadraticCurveTo(-size * 0.44, size * 0.1, -size * 0.3, -size * 0.34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#38b000';
    ctx.beginPath(); ctx.ellipse(-size * 0.16, -size * 0.44, size * 0.24, size * 0.13, -0.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(-size * 0.05, size * 0.46); ctx.lineTo(size * 0.16, size * 0.46); ctx.lineTo(size * 0.05, size * 0.72);
    ctx.closePath(); ctx.fill();
  } else if (item === 'shield') {
    ctx.fillStyle = 'rgba(89,194,255,0.35)';
    ctx.strokeStyle = '#a0e1ff'; ctx.lineWidth = size * 0.09;
    ctx.beginPath(); ctx.arc(0, 0, size * 0.48, 0, 6.29); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.ellipse(-size * 0.18, -size * 0.2, size * 0.13, size * 0.24, -0.6, 0, 6.29); ctx.stroke();
  } else if (item === 'peel') {
    ctx.strokeStyle = '#ffd93b'; ctx.lineWidth = size * 0.2; ctx.lineCap = 'round';
    for (const a of [-0.85, 0, 0.85]) {
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.05);
      ctx.quadraticCurveTo(Math.sin(a) * size * 0.62, -size * 0.52, Math.sin(a) * size * 0.74, size * 0.3);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(0, -size * 0.1, size * 0.15, 0, 6.29); ctx.fill();
  } else if (item === 'comet') {
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, size * 0.62);
    g.addColorStop(0, '#f3e8ff'); g.addColorStop(0.5, '#c77dff'); g.addColorStop(1, 'rgba(150,80,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, size * 0.62, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, r = i % 2 === 0 ? size * 0.4 : size * 0.16;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  return meta;
}

function panel(ctx, x, y, w, h, alpha = 0.66) {
  ctx.fillStyle = `rgba(18,14,44,${alpha})`;
  rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,207,63,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
}

function drawMinimap(ctx, state, x, y, w, h, big = false) {
  panel(ctx, x, y, w, h, big ? 0.55 : 0.62);
  const b = track.bounds, pad = 16;
  const sc = Math.min((w - pad * 2) / (b.maxX - b.minX), (h - pad * 2) / (b.maxY - b.minY));
  const ox = x + w / 2 - ((b.minX + b.maxX) / 2) * sc;
  const oy = y + h / 2 + 9 + ((b.minY + b.maxY) / 2) * sc;
  const map = (px, py) => [ox + px * sc, oy - py * sc];
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,246,236,0.92)'; ctx.lineWidth = big ? 13 : 9;
  ctx.beginPath();
  track.pts.forEach(([px, py], i) => { const [mx, my] = map(px, py); if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my); });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#434a61'; ctx.lineWidth = big ? 8 : 5.5;
  ctx.stroke();
  const [sx, sy] = map(track.pts[0][0], track.pts[0][1]);
  ctx.fillStyle = '#14141c'; ctx.fillRect(sx - 5, sy - 5, 10, 10);
  ctx.fillStyle = '#fff6ec'; ctx.fillRect(sx - 5, sy - 5, 5, 5); ctx.fillRect(sx, sy, 5, 5);
  for (const kart of state.karts) {
    const [mx, my] = map(kart.x, kart.y);
    ctx.fillStyle = kart.paint;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(20,16,46,0.8)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.6;
    ctx.beginPath(); ctx.arc(mx, my, kart.isPlayer ? 7 : 5, 0, 6.29); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,246,236,0.85)';
  ctx.font = `800 ${big ? 15 : 12}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText('LANTERN BAY CIRCUIT', x + 14, y + 10);
}

function drawHUD(ctx, state) {
  ctx.textBaseline = 'alphabetic';
  const p = player(state);
  const sorted = [...state.karts].sort((a, b) => a.place - b.place);
  // Position + standings (top-left).
  panel(ctx, 22, 20, 218, 268);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const flash = state.placeFlashT > 0 ? 1 + state.placeFlashT * 0.16 : 1;
  ctx.save(); ctx.translate(42, 92); ctx.scale(flash, flash);
  ctx.fillStyle = p.place === 1 ? '#ffcf3f' : '#fff6ec';
  ctx.font = `900 64px ${FONT}`;
  ctx.fillText(ORDINALS[p.place - 1], 0, 0);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,246,236,0.75)';
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText(`/ ${state.karts.length}`, 174, 92);
  sorted.forEach((k, i) => {
    const y = 122 + i * 20.5;
    if (k.isPlayer) { ctx.fillStyle = 'rgba(255,207,63,0.22)'; rr(ctx, 32, y - 14, 198, 19, 8); ctx.fill(); }
    ctx.fillStyle = k.paint;
    ctx.beginPath(); ctx.arc(48, y - 4, 6, 0, 6.29); ctx.fill();
    ctx.fillStyle = k.isPlayer ? '#ffcf3f' : '#fff6ec';
    ctx.font = `800 15px ${FONT}`;
    ctx.fillText(`${i + 1}. ${k.name}`, 62, y);
    ctx.fillStyle = 'rgba(255,246,236,0.6)';
    ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'right';
    ctx.fillText(k.finished ? 'FIN' : `L${k.lap}`, 222, y);
    ctx.textAlign = 'left';
  });
  // Lap + clock (top-centre).
  panel(ctx, W / 2 - 158, 20, 316, 86);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf3f';
  ctx.font = `900 40px ${FONT}`;
  ctx.fillText(`LAP ${p.lap} / ${TOTAL_LAPS}`, W / 2, 66);
  ctx.fillStyle = '#fff6ec';
  ctx.font = `800 20px ${FONT}`;
  ctx.fillText(`${formatTime(state.raceTime)}   ·   BEST ${formatTime(p.bestLap)}`, W / 2, 94);
  // Minimap (top-right).
  drawMinimap(ctx, state, W - 252, 20, 230, 178);
  ctx.textBaseline = 'alphabetic';
  // Item slot (bottom-left).
  panel(ctx, 22, H - 138, 196, 116);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,246,236,0.75)';
  ctx.font = `800 14px ${FONT}`;
  ctx.fillText('ITEM', 40, H - 112);
  if (p.item) {
    const pulse = 1 + Math.sin(state.time * 6) * 0.05;
    ctx.save(); ctx.translate(78, H - 66); ctx.scale(pulse, pulse); ctx.translate(-78, -(H - 66));
    drawItemIcon(ctx, 78, H - 66, 62, p.item);
    ctx.restore();
    ctx.fillStyle = ITEMS[p.item].color;
    ctx.font = `900 19px ${FONT}`;
    ctx.fillText(ITEMS[p.item].short, 122, H - 76);
    ctx.fillStyle = '#fff6ec'; ctx.font = `800 15px ${FONT}`;
    ctx.fillText('SPACE / CLICK', 122, H - 52);
  } else {
    ctx.strokeStyle = 'rgba(255,183,213,0.55)'; ctx.lineWidth = 2.4; ctx.setLineDash([6, 6]);
    rr(ctx, 46, H - 96, 64, 64, 14); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,183,213,0.8)';
    ctx.font = `900 30px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText('?', 78, H - 52);
    ctx.textAlign = 'left'; ctx.fillStyle = '#fff6ec'; ctx.font = `800 16px ${FONT}`;
    ctx.fillText('Grab a glowing', 122, H - 76);
    ctx.fillText('crate!', 122, H - 52);
  }
  if (p.shieldT > 0) {
    ctx.fillStyle = '#59c2ff'; ctx.font = `900 15px ${FONT}`;
    ctx.fillText(`🫧 SHIELD ${Math.ceil(p.shieldT)}s`, 40, H - 30);
  }
  // Speed (bottom-right).
  panel(ctx, W - 218, H - 138, 196, 116);
  const kmh = Math.round(Math.abs(p.speed) * 2.0);
  ctx.textAlign = 'center';
  ctx.fillStyle = p.boostT > 0 ? '#ff9a3d' : '#fff6ec';
  ctx.font = `900 56px ${FONT}`;
  ctx.fillText(String(kmh), W - 120, H - 64);
  ctx.fillStyle = 'rgba(255,246,236,0.75)';
  ctx.font = `800 16px ${FONT}`;
  ctx.fillText('km/h', W - 120, H - 34);
  const frac = clamp(Math.abs(p.speed) / 114, 0, 1);
  ctx.strokeStyle = 'rgba(255,246,236,0.25)'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(W - 120, H - 68, 56, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
  ctx.strokeStyle = p.boostT > 0 ? '#ff7847' : '#2ec4b6';
  ctx.beginPath(); ctx.arc(W - 120, H - 68, 56, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * frac)); ctx.stroke();
  // Drift charge.
  if (p.drifting) {
    const wBar = 240;
    ctx.fillStyle = 'rgba(18,14,44,0.66)';
    rr(ctx, W / 2 - wBar / 2, H - 86, wBar, 26, 13); ctx.fill();
    ctx.fillStyle = p.driftCharge > 0.55 ? '#59c2ff' : '#ffb347';
    rr(ctx, W / 2 - wBar / 2 + 4, H - 82, (wBar - 8) * clamp(p.driftCharge / 1.2, 0, 1), 18, 9); ctx.fill();
    ctx.fillStyle = '#fff6ec'; ctx.font = `900 15px ${FONT}`;
    ctx.fillText(p.driftCharge > 0.55 ? 'RELEASE FOR BOOST!' : 'DRIFTING…', W / 2, H - 68);
  }
  // Controls hint.
  if (state.hintT > 0 && state.screen === 'race') {
    ctx.globalAlpha = clamp(state.hintT / 2, 0, 1);
    ctx.fillStyle = 'rgba(18,14,44,0.62)';
    rr(ctx, W / 2 - 330, H - 46, 660, 34, 17); ctx.fill();
    ctx.fillStyle = '#fff6ec'; ctx.font = `700 17px ${FONT}`;
    ctx.fillText('W A S D / ←↑↓→ drive · SHIFT drift · SPACE item · P pause · M mute', W / 2, H - 23);
    ctx.globalAlpha = 1;
  }
  // Banner.
  if (state.bannerT > 0) {
    const t = state.bannerT;
    const scale = t > 1.95 ? 1 + (t - 1.95) * 1.6 : 1;
    ctx.save(); ctx.translate(W / 2, 196); ctx.scale(scale, scale);
    ctx.globalAlpha = clamp(t / 0.45, 0, 1);
    ctx.font = `900 58px ${FONT}`; ctx.textAlign = 'center';
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(20,16,46,0.85)';
    ctx.strokeText(state.banner, 0, 0);
    ctx.fillStyle = '#ffcf3f'; ctx.fillText(state.banner, 0, 0);
    if (state.subBanner) {
      ctx.font = `800 24px ${FONT}`;
      ctx.lineWidth = 6; ctx.strokeText(state.subBanner, 0, 48);
      ctx.fillStyle = '#fff6ec'; ctx.fillText(state.subBanner, 0, 48);
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
}

function drawCountdown(ctx, state) {
  const n = state.countShown;
  const label = n === 0 ? 'GO!' : String(clamp(n, 1, 3));
  const frac = 1 - ((state.countdown - 0.6) % 1);
  ctx.save(); ctx.translate(W / 2, 356);
  ctx.globalAlpha = 0.35 + frac * 0.65;
  ctx.strokeStyle = n === 0 ? '#2ec4b6' : '#ffcf3f'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(0, 0, 96 - frac * 26, 0, 6.29); ctx.stroke();
  ctx.font = `900 ${n === 0 ? 104 : 128}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(20,16,46,0.9)';
  ctx.strokeText(label, 0, 6);
  ctx.fillStyle = n === 0 ? '#2ec4b6' : '#ffcf3f';
  ctx.fillText(label, 0, 6);
  ctx.restore();
  ctx.fillStyle = 'rgba(18,14,44,0.66)';
  rr(ctx, W / 2 - 380, 492, 760, 42, 21); ctx.fill();
  ctx.fillStyle = '#fff6ec'; ctx.font = `800 25px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('8 karts · 3 laps · items live — first across the line wins', W / 2, 521);
}

function drawTitle(ctx, state) {
  ctx.textBaseline = 'alphabetic';
  const scrim = ctx.createLinearGradient(0, 0, 0, H);
  scrim.addColorStop(0, 'rgba(16,10,40,0.62)'); scrim.addColorStop(0.45, 'rgba(16,10,40,0.12)');
  scrim.addColorStop(1, 'rgba(16,10,40,0.72)');
  ctx.fillStyle = scrim; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  // Lantern dots over the title.
  for (let i = 0; i < 13; i++) {
    const x = W / 2 - 360 + i * 60;
    const y = 64 + Math.sin(i / 12 * Math.PI) * 16 + Math.sin(state.time * 2 + i) * 3;
    const colors = ['#ff5d8f', '#ffd93b', '#2ec4b6', '#ff8c42'];
    ctx.fillStyle = colors[i % 4];
    ctx.beginPath(); ctx.ellipse(x, y, 11, 14, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,246,236,0.85)';
    ctx.beginPath(); ctx.ellipse(x, y, 5, 8, 0, 0, 6.29); ctx.fill();
  }
  ctx.font = `900 104px ${FONT}`;
  ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(20,16,46,0.9)';
  ctx.strokeText('LANTERN BAY', W / 2, 178);
  const tg = ctx.createLinearGradient(0, 96, 0, 186);
  tg.addColorStop(0, '#fff3d6'); tg.addColorStop(0.55, '#ffcf3f'); tg.addColorStop(1, '#ff7847');
  ctx.fillStyle = tg; ctx.fillText('LANTERN BAY', W / 2, 178);
  ctx.font = `900 62px ${FONT}`;
  ctx.lineWidth = 12; ctx.strokeText('K A R T   G P', W / 2, 244);
  ctx.fillStyle = '#ff8fb5'; ctx.fillText('K A R T   G P', W / 2, 244);
  ctx.fillStyle = '#fff6ec'; ctx.font = `700 24px ${FONT}`;
  ctx.fillText('A sunset sprint around the harbour — drift the bends, grab the crates, beat 7 rivals over 3 laps.', W / 2, 288);
  // Roster chips.
  const roster = [...state.karts].sort((a, b) => a.place - b.place);
  roster.forEach((k, i) => {
    const x = W / 2 - 4 * 118 + i * 118 + 8, y = H - 196;
    panel(ctx, x, y, 106, 64, 0.72);
    ctx.fillStyle = k.paint;
    ctx.beginPath(); ctx.arc(x + 53, y + 24, 13, 0, 6.29); ctx.fill();
    ctx.fillStyle = k.isPlayer ? '#ffcf3f' : '#fff6ec';
    ctx.font = `900 17px ${FONT}`;
    ctx.fillText(k.name, x + 53, y + 56);
  });
  const pulse = 0.72 + Math.sin(state.time * 4.4) * 0.28;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffcf3f'; ctx.font = `900 38px ${FONT}`;
  ctx.fillText('▶  CLICK OR PRESS ENTER TO RACE', W / 2, H - 92);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,246,236,0.92)'; ctx.font = `700 20px ${FONT}`;
  ctx.fillText('W A S D / arrows — drive · SHIFT — drift (release for boost) · SPACE / click — use item', W / 2, H - 52);
  drawMinimap(ctx, state, W - 252, 20, 230, 178);
}

function drawFinish(ctx, state) {
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(16,10,40,0.55)'; ctx.fillRect(0, 0, W, H);
  const p = player(state);
  const won = p.place === 1;
  panel(ctx, W / 2 - 330, 92, 660, 560, 0.95);
  ctx.textAlign = 'center';
  ctx.font = `900 64px ${FONT}`;
  ctx.fillStyle = won ? '#ffcf3f' : '#fff6ec';
  ctx.fillText(won ? '🏆 YOU WIN!' : `FINISHED ${ORDINALS[p.place - 1]}`, W / 2, 170);
  ctx.fillStyle = 'rgba(255,246,236,0.85)'; ctx.font = `700 22px ${FONT}`;
  ctx.fillText(won ? 'First across the line at Lantern Bay!' : 'The lanterns are lit — run it back and take the crown.', W / 2, 214);
  (state.results || []).forEach((r, i) => {
    const y = 262 + i * 44;
    if (r.isPlayer) { ctx.fillStyle = 'rgba(255,207,63,0.2)'; rr(ctx, W / 2 - 300, y - 30, 600, 40, 12); ctx.fill(); }
    ctx.fillStyle = r.paint;
    ctx.beginPath(); ctx.arc(W / 2 - 258, y - 9, 11, 0, 6.29); ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = i === 0 ? '#ffcf3f' : '#fff6ec';
    ctx.font = `900 26px ${FONT}`;
    ctx.fillText(`${ORDINALS[i]}`, W / 2 - 232, y);
    ctx.fillText(r.name, W / 2 - 140, y);
    ctx.textAlign = 'right';
    ctx.font = `800 24px ${FONT}`;
    ctx.fillText(formatTime(r.time), W / 2 + 150, y);
    ctx.fillStyle = 'rgba(255,246,236,0.65)'; ctx.font = `700 19px ${FONT}`;
    ctx.fillText(`best ${formatTime(r.bestLap)}`, W / 2 + 288, y);
    ctx.textAlign = 'center';
  });
  const pulse = 0.72 + Math.sin(state.time * 4.4) * 0.28;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffcf3f'; ctx.font = `900 32px ${FONT}`;
  ctx.fillText('ENTER / CLICK — RACE AGAIN', W / 2, 622);
  ctx.globalAlpha = 1;
}

export function render(ctx, state, scenery, dt = 0) {
  const cam = makeCamera(state, dt);
  drawSky(ctx, state, cam, scenery);
  drawLighthouse(ctx, cam, scenery, state.time);
  drawTrack(ctx, state, cam);
  drawGrandstand(ctx, cam);
  drawGantry(ctx, cam, state);
  drawWorld(ctx, state, cam, scenery);
  // Boost speed-lines + vignette.
  const p = player(state);
  if (p.boostT > 0 && state.screen === 'race') {
    ctx.strokeStyle = 'rgba(255,246,236,0.35)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + state.time * 2.2;
      const r0 = 430 + (i % 3) * 60, r1 = r0 + 90;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.62);
      ctx.lineTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1 * 0.62);
      ctx.stroke();
    }
  }
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, 'rgba(10,6,30,0)'); vig.addColorStop(1, 'rgba(10,6,30,0.34)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);

  if (state.screen === 'title') drawTitle(ctx, state);
  else if (state.screen === 'countdown') { drawHUD(ctx, state); drawCountdown(ctx, state); }
  else if (state.screen === 'race') drawHUD(ctx, state);
  else if (state.screen === 'finish') { drawHUD(ctx, state); drawFinish(ctx, state); }

  if (state.paused) {
    ctx.fillStyle = 'rgba(16,10,40,0.6)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff6ec'; ctx.font = `900 64px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, H / 2);
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText('P / Esc to resume · R to restart', W / 2, H / 2 + 48);
  }
  if (state.muted) {
    ctx.fillStyle = 'rgba(18,14,44,0.7)';
    rr(ctx, W - 118, H - 44, 96, 32, 16); ctx.fill();
    ctx.fillStyle = '#fff6ec'; ctx.font = `800 17px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText('🔇 MUTED', W - 70, H - 22);
  }
}
