// The Lantern Bay circuit: a closed Catmull-Rom loop around the harbour,
// sampled into an arc-length table every system (physics, AI, render) shares.
import { clamp } from './random.js';

// Control points (x east, y north). Start/finish sits on the harbour straight.
const CONTROL = [
  [0, -330], [270, -310], [445, -175], [405, 15], [535, 155], [440, 330],
  [215, 305], [125, 440], [-85, 385], [-175, 480], [-365, 365], [-335, 155],
  [-510, 35], [-440, -175], [-265, -245], [-145, -365],
];
const PER_SEGMENT = 44;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export const track = (() => {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < PER_SEGMENT; j++) pts.push(catmull(p0, p1, p2, p3, j / PER_SEGMENT));
  }
  const count = pts.length;
  const cum = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const a = pts[i], b = pts[(i + 1) % count];
    cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[count];

  function sampleAt(s) {
    let d = ((s % length) + length) % length;
    let lo = 0, hi = count;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid + 1] < d) lo = mid + 1; else hi = mid; }
    const i = lo % count;
    const segLen = Math.max(0.0001, cum[i + 1] - cum[i]);
    const t = clamp((d - cum[i]) / segLen, 0, 1);
    const a = pts[i], b = pts[(i + 1) % count];
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const m = Math.hypot(tx, ty) || 1; tx /= m; ty /= m;
    return { x, y, tx, ty, nx: ty, ny: -tx, idx: i, s: d }; // n = right-hand normal
  }

  // Nearest centreline point, searched in a window around the last known index
  // so progress can never teleport across the infield.
  function nearest(x, y, lastIdx) {
    let best = null;
    for (let k = -30; k <= 30; k++) {
      const i = ((lastIdx + k) % count + count) % count;
      const p = pts[i];
      const dx = x - p[0], dy = y - p[1];
      const d2 = dx * dx + dy * dy;
      if (!best || d2 < best.d2) best = { idx: i, d2 };
    }
    const c = sampleAt(cum[best.idx]);
    const lat = (x - c.x) * c.nx + (y - c.y) * c.ny;
    return { s: c.s, lat, idx: best.idx, dist: Math.sqrt(best.d2), centre: c };
  }

  // How sharply the road bends ahead (0 = straight) — AI braking cue.
  function curvatureAt(s) {
    const a = sampleAt(s), b = sampleAt(s + 55);
    return Math.abs(Math.atan2(a.tx * b.ty - a.ty * b.tx, a.tx * b.tx + a.ty * b.ty));
  }

  // Bounds for the minimap.
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [x, y] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }

  return { pts, cum, count, length, sampleAt, nearest, curvatureAt, bounds: { minX, maxX, minY, maxY } };
})();

// Item-crate rows: fractions of a lap, four crates across the road.
export const CRATE_ROWS = [0.07, 0.2, 0.34, 0.47, 0.6, 0.74, 0.87];
export const CRATE_LATS = [-9.5, -3.2, 3.2, 9.5];
