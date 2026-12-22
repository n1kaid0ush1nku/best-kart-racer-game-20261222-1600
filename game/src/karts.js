// karts.js — kart bodies, arcade physics (grip, drift, mini-turbo), and the
// seven rival drivers. A kart is a plain object; main.js owns the race state
// and items.js owns what a held item does when fired.

import { CENTRE, TRACK_N, START_INDEX, roadPoint, sampleAt, surfaceAt, nearestSample } from './track.js';

export const RACERS = [
  { name: 'You',       body: '#e63b4e', trim: '#ffd97a', helmet: '#fff3d6' },
  { name: 'Momo',      body: '#ff8fab', trim: '#ffffff', helmet: '#ffe5ec' },
  { name: 'Captain',   body: '#2e86de', trim: '#f6e58d', helmet: '#dff3ff' },
  { name: 'Pesto',     body: '#27ae60', trim: '#fef9e7', helmet: '#e8f8e8' },
  { name: 'Violet',    body: '#8e44ad', trim: '#f5c6ff', helmet: '#f3e5ff' },
  { name: 'Saffron',   body: '#f39c12', trim: '#7b241c', helmet: '#fff0d6' },
  { name: 'Noodle',    body: '#16a6a6', trim: '#ffffff', helmet: '#d9fbfb' },
  { name: 'Biscuit',   body: '#b9773f', trim: '#ffe9c9', helmet: '#fff4e0' },
];

const TOP_SPEED = 430;        // world units per second on asphalt
const ACCEL = 360;
const BRAKE = 620;
const REVERSE_TOP = 130;

export function makeKart(i, isPlayer) {
  // Two-column starting grid behind the line, player in the last slot:
  // eight karts, seven of them between you and the first corner.
  const row = Math.floor(i / 2), col = i % 2;
  const slot = roadPoint(START_INDEX - 6 - row * 7, col === 0 ? -0.42 : 0.42);
  const s = sampleAt(START_INDEX - 6 - row * 7);
  return {
    i, isPlayer,
    name: RACERS[i].name, paint: RACERS[i],
    x: slot.x, y: slot.y,
    vx: 0, vy: 0,
    heading: Math.atan2(s.ty, s.tx),
    steerVis: 0,
    progress: START_INDEX - 6 - row * 7,   // unwrapped centreline index
    lastIndex: START_INDEX - 6 - row * 7,
    lap: 1, place: i + 1,
    item: null, shield: 0, boost: 0, spin: 0, spinDir: 1,
    drifting: 0, driftCharge: 0, driftDir: 0,
    offroad: false, finished: 0, finishTime: 0,
    skill: isPlayer ? 1 : 0.90 + ((i * 37) % 10) * 0.011,  // 0.90..0.999
    laneBias: ((i * 53) % 7 - 3) * 0.16,
    wobble: i * 1.7,
    itemTimer: 2 + i,
    skid: [],
  };
}

export function speedOf(k) { return Math.hypot(k.vx, k.vy); }
export function forwardSpeed(k) {
  return k.vx * Math.cos(k.heading) + k.vy * Math.sin(k.heading);
}

function wrapDelta(d) {
  while (d > TRACK_N / 2) d -= TRACK_N;
  while (d < -TRACK_N / 2) d += TRACK_N;
  return d;
}

// Advance one kart by dt under a control input {throttle, brake, steer, drift}.
// Returns events worth a sound or a particle burst.
export function stepKart(k, input, dt, raceTime) {
  const events = [];
  const surface = surfaceAt(k.x, k.y);
  k.offroad = surface === 'grass';
  const gripCap = surface === 'road' ? TOP_SPEED : surface === 'dirt' ? TOP_SPEED * 0.82 : TOP_SPEED * 0.46;

  if (k.spin > 0) {
    k.spin -= dt;
    k.heading += k.spinDir * 9 * dt * Math.min(1, k.spin * 2);
    k.vx *= Math.pow(0.12, dt); k.vy *= Math.pow(0.12, dt);
    input = { throttle: 0, brake: 0, steer: 0, drift: false };
    if (k.spin <= 0) events.push('spinEnd');
  }

  const fx = Math.cos(k.heading), fy = Math.sin(k.heading);
  let fSpeed = k.vx * fx + k.vy * fy;
  let lSpeed = -k.vx * fy + k.vy * fx;

  // Drift: hold it through a turn to charge a mini-turbo, release to fire.
  const wantDrift = input.drift && Math.abs(input.steer) > 0.2 && fSpeed > 190 && k.spin <= 0;
  if (wantDrift && !k.drifting) { k.drifting = 1; k.driftDir = Math.sign(input.steer); k.driftCharge = 0; }
  if (k.drifting) {
    if (!input.drift || fSpeed < 120) {
      if (k.driftCharge > 0.55) { k.boost = Math.max(k.boost, 0.55 + k.driftCharge * 0.5); events.push('miniTurbo'); }
      k.drifting = 0; k.driftCharge = 0;
    } else {
      k.driftCharge = Math.min(1.4, k.driftCharge + dt);
    }
  }

  const turnRate = (k.drifting ? 2.55 : 1.95) * Math.min(1, Math.abs(fSpeed) / 170) *
    (fSpeed < 0 ? -1 : 1);
  k.heading += input.steer * turnRate * dt * (k.drifting ? 1 + 0.35 * Math.sign(input.steer) * k.driftDir : 1);
  k.steerVis += (input.steer - k.steerVis) * Math.min(1, dt * 10);

  const boosting = k.boost > 0;
  if (boosting) k.boost -= dt;
  const cap = boosting ? TOP_SPEED * 1.38 : gripCap;
  if (input.throttle > 0) {
    const pull = ACCEL * (boosting ? 1.7 : 1) * Math.max(0, 1 - fSpeed / (cap * 1.12));
    fSpeed += pull * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (fSpeed > 24) fSpeed -= BRAKE * input.brake * dt;
    else fSpeed = Math.max(-REVERSE_TOP, fSpeed - ACCEL * 0.7 * input.brake * dt);
  }
  // Rolling drag and the soft cap: boost and pads may exceed it briefly.
  fSpeed -= fSpeed * (k.offroad ? 0.85 : 0.22) * dt;
  if (fSpeed > cap) fSpeed -= (fSpeed - cap) * Math.min(1, dt * 2.4);
  // Lateral grip: the heart of the arcade feel. Drifting loosens it.
  const grip = k.drifting ? 2.1 : 9.5;
  lSpeed *= Math.exp(-grip * dt);
  if (k.drifting) lSpeed += k.driftDir * 130 * dt;

  const nfx = Math.cos(k.heading), nfy = Math.sin(k.heading);
  k.vx = nfx * fSpeed - nfy * lSpeed;
  k.vy = nfy * fSpeed + nfx * lSpeed;
  k.x += k.vx * dt;
  k.y += k.vy * dt;
  k.fSpeed = fSpeed; k.lSpeed = lSpeed; k.surface = surface;

  // Race progress: unwrapped centreline index, laps counted at the line.
  const near = nearestSample(k.x, k.y);
  const delta = wrapDelta(near.index - k.lastIndex);
  if (Math.abs(delta) < 60) k.progress += delta;
  k.lastIndex = near.index;
  const lapNow = Math.floor((k.progress - START_INDEX) / TRACK_N) + 1;
  if (lapNow > k.lap && raceTime > 4) events.push('lap');
  k.lap = Math.max(1, lapNow);

  if (k.shield > 0) k.shield -= dt;
  return events;
}

// Soft circle collisions between karts: shove apart, trade a little speed.
export function collideKarts(karts) {
  for (let a = 0; a < karts.length; a++) {
    for (let b = a + 1; b < karts.length; b++) {
      const A = karts[a], B = karts[b];
      const dx = B.x - A.x, dy = B.y - A.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 46 * 46 || d2 === 0) continue;
      const d = Math.sqrt(d2), push = (46 - d) / 2;
      const ux = dx / d, uy = dy / d;
      A.x -= ux * push; A.y -= uy * push;
      B.x += ux * push; B.y += uy * push;
      const rel = (B.vx - A.vx) * ux + (B.vy - A.vy) * uy;
      if (rel < 0) {
        A.vx += ux * rel * 0.42; A.vy += uy * rel * 0.42;
        B.vx -= ux * rel * 0.42; B.vy -= uy * rel * 0.42;
      }
    }
  }
}

// Rival driver: chase a point up the centreline, brake for curvature,
// wander their line a little, and rubber-band gently toward the player so
// the pack stays a race instead of a parade.
export function aiInput(k, player, dt, raceTime) {
  const lookAhead = 16 + speedOf(k) * 0.055;
  const lane = Math.max(-0.62, Math.min(0.62,
    k.laneBias + Math.sin(raceTime * 0.35 + k.wobble) * 0.28));
  const target = roadPoint(k.lastIndex + lookAhead, lane);
  const want = Math.atan2(target.y - k.y, target.x - k.x);
  let diff = want - k.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Curvature ahead sets the corner speed; skill and rubber-banding scale it.
  let curve = 0;
  for (let j = 6; j < 34; j += 4) curve = Math.max(curve, sampleAt(k.lastIndex + j).curve);
  const gap = player.progress - k.progress;             // >0: rival behind player
  const band = Math.max(-0.045, Math.min(0.075, gap * 0.00045));
  const cornerSpeed = TOP_SPEED * k.skill * (1 + band) *
    Math.max(0.42, 1 - curve * 1.55);
  const f = forwardSpeed(k);
  const throttle = f < cornerSpeed ? 1 : 0.25;
  const brake = f > cornerSpeed * 1.14 ? 0.8 : 0;
  const drift = Math.abs(diff) > 0.62 && f > 250;
  return { throttle, brake, steer, drift };
}

export { CENTRE };
