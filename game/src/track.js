// Ember Ridge Circuit: the track. A closed Catmull-Rom loop sampled into a
// dense centreline, with a dirt shortcut that cuts the eastern hairpin, two
// boost pads, and fixed item-box rows. All geometry is derived from the
// centreline, so laps, positions and the minimap share one source of truth.
import { clamp, lerp } from './random.js';

export const TRACK_HALF_WIDTH = 88;
export const LAP_COUNT = 3;

// Control points of the loop (world units, y grows downwards).
const CONTROL = [
  [320, 1380], [720, 1500], [1180, 1460], [1650, 1330], [2050, 1120],
  [2280, 820], [2140, 520], [1750, 360], [1350, 400], [1060, 660],
  [760, 520], [430, 580], [260, 900], [300, 1220],
];

// Dirt shortcut: a straight strip across the infield, from the approach of
// the eastern hairpin (progress p1) to its exit (progress p2). Driving it is
// shorter but slower-gripping; the progress mapping keeps lap math honest.
const SHORTCUT = {
  ax: 1810, ay: 1180,
  bx: 1990, by: 640,
  halfWidth: 46,
};

export function buildTrack() {
  const pts = sampleClosedSpline(CONTROL, 24);
  const n = pts.length;
  const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    cum[i + 1] = cum[i] + Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y);
  }
  const total = cum[n];
  const track = { pts, cum, total, n };

  // Shortcut anchor progress: nearest centreline distance of each end.
  const a = nearestOnTrack(track, SHORTCUT.ax, SHORTCUT.ay);
  const b = nearestOnTrack(track, SHORTCUT.bx, SHORTCUT.by);
  track.shortcut = { ...SHORTCUT, p1: a.dist, p2: b.dist };

  // Boost pads: flat spots on the start straight and the back straight.
  track.pads = [
    padAt(track, 0.06),
    padAt(track, 0.52),
  ];
  // Item-box rows: three rows of three boxes across the track.
  track.boxRows = [0.18, 0.42, 0.68, 0.86].map((f) => boxRowAt(track, f));
  // World bounds for the grass decoration scatter.
  track.bounds = { minX: 120, minY: 220, maxX: 2440, maxY: 1640 };
  return track;
}

function padAt(track, fraction) {
  const p = pointAt(track, fraction * track.total);
  return { x: p.x, y: p.y, angle: p.angle, w: 150, h: 64 };
}

function boxRowAt(track, fraction) {
  const centre = pointAt(track, fraction * track.total);
  const nx = Math.cos(centre.angle + Math.PI / 2);
  const ny = Math.sin(centre.angle + Math.PI / 2);
  return [-52, 0, 52].map((off) => ({
    x: centre.x + nx * off,
    y: centre.y + ny * off,
    dist: fraction * track.total,
    taken: false,
    respawnIn: 0,
  }));
}

function sampleClosedSpline(control, perSegment) {
  const pts = [];
  const n = control.length;
  for (let i = 0; i < n; i++) {
    const p0 = control[(i - 1 + n) % n];
    const p1 = control[i];
    const p2 = control[(i + 1) % n];
    const p3 = control[(i + 2) % n];
    for (let s = 0; s < perSegment; s++) {
      const t = s / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      pts.push({
        x: 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        y: 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      });
    }
  }
  return pts;
}

// Nearest centreline sample to (x, y): { index, dist, d2 } where dist is the
// distance along the track (0..total) and d2 the squared lateral distance.
export function nearestOnTrack(track, x, y) {
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < track.n; i++) {
    const p = track.pts[i];
    const dx = p.x - x;
    const dy = p.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return { index: best, dist: track.cum[best], d2: bestD2 };
}

// Position and heading at distance `d` along the track (wraps).
export function pointAt(track, d) {
  const total = track.total;
  let dd = ((d % total) + total) % total;
  let lo = 0;
  let hi = track.n;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] <= dd) lo = mid;
    else hi = mid;
  }
  const i = lo;
  const j = (i + 1) % track.n;
  const segLen = track.cum[i + 1] - track.cum[i];
  const t = segLen > 0 ? (dd - track.cum[i]) / segLen : 0;
  const x = lerp(track.pts[i].x, track.pts[j].x, t);
  const y = lerp(track.pts[i].y, track.pts[j].y, t);
  return { x, y, angle: Math.atan2(track.pts[j].y - track.pts[i].y, track.pts[j].x - track.pts[i].x) };
}

// Curvature ahead: how sharply the track turns over the next `ahead` units.
export function curvatureAhead(track, dist, ahead) {
  const a0 = pointAt(track, dist).angle;
  const a1 = pointAt(track, dist + ahead).angle;
  let d = a1 - a0;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Where is (x, y) relative to the racing surface?
// Returns { onTrack, onDirt, dist } — dist is the along-track distance, mapped
// through the shortcut while the kart is inside its corridor.
export function surfaceAt(track, x, y) {
  const s = track.shortcut;
  const dx = s.bx - s.ax;
  const dy = s.by - s.ay;
  const len2 = dx * dx + dy * dy;
  let t = ((x - s.ax) * dx + (y - s.ay) * dy) / len2;
  t = clamp(t, 0, 1);
  const cx = s.ax + dx * t;
  const cy = s.ay + dy * t;
  const dc2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
  if (dc2 < s.halfWidth * s.halfWidth) {
    return { onTrack: true, onDirt: true, dist: lerp(s.p1, s.p2, t), lateral: Math.sqrt(dc2) };
  }
  const near = nearestOnTrack(track, x, y);
  const lateral = Math.sqrt(near.d2);
  return { onTrack: lateral <= TRACK_HALF_WIDTH + 12, onDirt: false, dist: near.dist, lateral };
}

// Start-grid slots: 6 karts, two columns, just behind the start line.
export function gridSlots(track) {
  const slots = [];
  for (let i = 0; i < 6; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2; // 0 = left, 1 = right
    const back = 46 + row * 62;
    const p = pointAt(track, track.total - back);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    const side = col === 0 ? -42 : 42;
    slots.push({ x: p.x + nx * side, y: p.y + ny * side, angle: p.angle });
  }
  return slots;
}
