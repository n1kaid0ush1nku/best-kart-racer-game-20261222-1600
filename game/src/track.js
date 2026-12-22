// track.js — the Lantern Loop circuit: one closed centreline, sampled once,
// plus everything placed relative to it (item boxes, boost pads, the bamboo
// shortcut, lanterns and trees). Pure geometry; no drawing of karts here.

export const ROAD_HALF = 96;          // half the asphalt width, world units
export const SAMPLES_PER_SPAN = 26;   // centreline samples between control points

// Control points of the loop, counter-clockwise from the start straight.
// The shape is a lantern seen from above: a long bottom straight, a fast
// right sweep, a tight hairpin at the top-right, and a wavy left return.
const CONTROL = [
  [-560, 430], [-200, 480], [200, 480], [540, 410],
  [700, 190], [610, -40], [770, -290], [590, -520],
  [210, -460], [-40, -610], [-430, -520], [-650, -290],
  [-520, -30], [-710, 190],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function buildCentreline() {
  const pts = CONTROL.map(([x, y]) => ({ x, y }));
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i];
    const p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SPAN; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SPAN));
    }
  }
  // Tangents, normals and a curvature estimate per sample (for AI braking).
  const m = samples.length;
  for (let i = 0; i < m; i++) {
    const a = samples[(i + m - 1) % m], b = samples[(i + 1) % m];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len; samples[i].ty = dy / len;
    samples[i].nx = -samples[i].ty; samples[i].ny = samples[i].tx;
    const c = samples[(i + 8) % m];
    samples[i].curve = Math.abs(Math.atan2(c.y - samples[i].y, c.x - samples[i].x) -
      Math.atan2(samples[i].ty, samples[i].tx));
  }
  return samples;
}

export const CENTRE = buildCentreline();
export const TRACK_N = CENTRE.length;
// The start/finish line sits on the bottom straight, sample 40.
export const START_INDEX = 40;

export function sampleAt(index) {
  return CENTRE[((Math.round(index) % TRACK_N) + TRACK_N) % TRACK_N];
}

// A point on the road: centreline sample plus a lateral offset (-1..1 of half width).
export function roadPoint(index, lateral = 0) {
  const s = sampleAt(index);
  return { x: s.x + s.nx * lateral * ROAD_HALF, y: s.y + s.ny * lateral * ROAD_HALF, s };
}

// Nearest centreline sample to a world point. The loop's straights are far
// apart, so a global search is unambiguous everywhere a kart can reach.
export function nearestSample(x, y) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < TRACK_N; i++) {
    const dx = CENTRE[i].x - x, dy = CENTRE[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// The bamboo shortcut: a dirt chord cutting the top-right hairpin. Riding it
// is slower per metre than asphalt but much shorter — and it holds a boost pad.
export const SHORTCUT = {
  a: roadPoint(150, -0.4),
  mid: { x: 430, y: -330 },
  b: roadPoint(196, 0.3),
  half: 58,
};

function distToSegment(px, py, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y;
  const wx = px - a.x, wy = py - a.y;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(px - (a.x + vx * t), py - (a.y + vy * t));
}

export function onShortcut(x, y) {
  return Math.min(
    distToSegment(x, y, SHORTCUT.a, SHORTCUT.mid),
    distToSegment(x, y, SHORTCUT.mid, SHORTCUT.b),
  ) < SHORTCUT.half;
}

// Surface under a kart: 'road' | 'dirt' (shortcut) | 'grass'.
export function surfaceAt(x, y) {
  if (nearestSample(x, y).dist <= ROAD_HALF) return 'road';
  if (onShortcut(x, y)) return 'dirt';
  return 'grass';
}

// Item boxes: rows of three across the road at four places on the lap.
export const ITEM_ROWS = [86, 168, 252, 322];
export function makeItemBoxes() {
  const boxes = [];
  for (const idx of ITEM_ROWS) {
    for (const lat of [-0.55, 0, 0.55]) {
      const p = roadPoint(idx, lat);
      boxes.push({ x: p.x, y: p.y, taken: 0, spin: Math.random() * 6.28 });
    }
  }
  // One brave box in the middle of the shortcut.
  boxes.push({ x: SHORTCUT.mid.x, y: SHORTCUT.mid.y, taken: 0, spin: 1.3 });
  return boxes;
}

// Boost pads: one on the shortcut exit, one feeding the left-hand sweep.
export const BOOST_PADS = [
  { ...roadPoint(190, 0.25), angle: Math.atan2(sampleAt(190).ty, sampleAt(190).tx) },
  { x: (SHORTCUT.mid.x + SHORTCUT.b.x) / 2, y: (SHORTCUT.mid.y + SHORTCUT.b.y) / 2, angle: -2.2 },
  { ...roadPoint(300, -0.3), angle: Math.atan2(sampleAt(300).ty, sampleAt(300).tx) },
];

// Deterministic decoration scatter (seeded, so screenshots are stable):
// lanterns hug the road edge, trees and rocks fill the infield and outfield.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function makeDecor() {
  const rnd = seededRandom(20261222);
  const lanterns = [], trees = [], rocks = [], flowers = [];
  for (let i = 0; i < TRACK_N; i += 13) {
    const side = (i / 13) % 2 === 0 ? 1 : -1;
    const p = roadPoint(i, side * 1.28);
    lanterns.push({ x: p.x, y: p.y, hue: [28, 350, 45, 190][(i / 13 | 0) % 4], sway: rnd() * 6.28 });
  }
  let guard = 0;
  while (trees.length < 90 && guard++ < 4000) {
    const x = -1050 + rnd() * 2100, y = -850 + rnd() * 1550;
    if (nearestSample(x, y).dist < ROAD_HALF + 70 || onShortcut(x, y)) continue;
    trees.push({ x, y, r: 26 + rnd() * 30, tone: rnd() });
  }
  guard = 0;
  while (rocks.length < 34 && guard++ < 2000) {
    const x = -1000 + rnd() * 2000, y = -800 + rnd() * 1450;
    if (nearestSample(x, y).dist < ROAD_HALF + 34 || onShortcut(x, y)) continue;
    rocks.push({ x, y, r: 8 + rnd() * 16, rot: rnd() * 6.28 });
  }
  guard = 0;
  while (flowers.length < 220 && guard++ < 6000) {
    const x = -1020 + rnd() * 2040, y = -820 + rnd() * 1500;
    if (nearestSample(x, y).dist < ROAD_HALF + 12) continue;
    flowers.push({ x, y, hue: [330, 45, 265, 0][(rnd() * 4) | 0] });
  }
  // The festival pond in the infield, with a little arched bridge silhouette.
  const pond = { x: -60, y: -60, rx: 300, ry: 190 };
  return { lanterns, trees, rocks, flowers, pond };
}

export const WORLD = { minX: -1080, maxX: 1080, minY: -880, maxY: 720 };
