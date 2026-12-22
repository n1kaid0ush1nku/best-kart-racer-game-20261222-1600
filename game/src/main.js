// main.js — Lantern Loop Kart: race state machine, input, camera, particles
// and the glue between track, karts, items, audio and render.
// Eight karts, three laps, item boxes, drifting mini-turbos and a bamboo
// shortcut, all on one festival-night circuit. No network, no assets.

import { TRACK_N, START_INDEX, BOOST_PADS, makeItemBoxes, makeDecor, roadPoint, sampleAt } from './track.js';
import { makeKart, stepKart, collideKarts, aiInput, speedOf } from './karts.js';
import { ITEMS, drawItem, useItem, stepHazards } from './items.js';
import { initAudio, engineSound, musicStep, setMuted, isMuted, sfx } from './audio.js';
import {
  VIEW_W, VIEW_H, drawWorld, drawHud, drawTitle, drawCountdown,
  drawResults, drawPaused, ordinal,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const LAPS_TOTAL = 3;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
if (SHOT) document.body.classList.add('shot');   // full-bleed canvas for screenshots

const state = {
  phase: 'title',            // title | countdown | race | results
  paused: false,
  karts: [],
  boxes: makeItemBoxes(),
  slicks: [],
  seekers: [],
  particles: [],
  decor: makeDecor(),
  raceTime: 0,
  countdown: 0,
  lastCountBeep: 99,
  message: '',
  messageT: 0,
  lapsTotal: LAPS_TOTAL,
  finishOrder: 0,
};
const camera = { x: 0, y: 0, zoom: 0.62 };
const keys = new Set();
let elapsed = 0;

function resetRace() {
  state.karts = Array.from({ length: 8 }, (_, i) => makeKart(i, i === 0));
  // The player starts last; rivals fill the grid ahead in shuffled order.
  const rivalSlots = [1, 2, 3, 4, 5, 6, 7];
  state.karts[0] = makeKart(0, true);
  placeOnGrid(state.karts[0], 7);
  state.karts[0].progress -= 0.6;   // last slot, no tie with the kart beside
  rivalSlots.forEach((kartIndex, slot) => {
    state.karts[kartIndex] = makeKart(kartIndex, false);
    placeOnGrid(state.karts[kartIndex], slot);
  });
  state.boxes = makeItemBoxes();
  state.slicks = [];
  state.seekers = [];
  state.particles = [];
  state.raceTime = 0;
  state.finishOrder = 0;
  state.message = '';
  state.messageT = 0;
  updatePlaces();
  snapCameraToPlayer(0.86);
}

function placeOnGrid(kart, slot) {
  const row = Math.floor(slot / 2), col = slot % 2;
  const index = START_INDEX - 7 - row * 8;
  const p = roadPoint(index, col === 0 ? -0.42 : 0.42);
  const s = sampleAt(index);
  kart.x = p.x; kart.y = p.y;
  kart.heading = Math.atan2(s.ty, s.tx);
  kart.progress = index;
  kart.lastIndex = index;
  kart.place = slot + 1;
}

function snapCameraToPlayer(zoom) {
  const p = state.karts[0];
  camera.x = p.x; camera.y = p.y; camera.zoom = zoom;
}

function say(message, seconds = 2.2) {
  state.message = message;
  state.messageT = seconds;
}

function burst(x, y, color, count, speed = 160, size = 4, life = 0.7) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.5 + Math.random() * 0.8), maxLife: life,
      color, size: size * (0.6 + Math.random() * 0.9), grow: false,
    });
  }
}

function updatePlaces() {
  const sorted = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((kart, i) => { kart.place = i + 1; });
}

function playerInput() {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: keys.has('shift'),
  };
}

function firePlayerItem() {
  const player = state.karts[0];
  if (state.phase !== 'race' || state.paused || !player.item) return;
  const event = useItem(player, state);
  if (event) announceItemEvent(event, player);
}

function announceItemEvent(event, kart) {
  const near = Math.hypot(kart.x - state.karts[0].x, kart.y - state.karts[0].y) < 700;
  if (event === 'boost') { if (near) sfx.boost(); burst(kart.x, kart.y, '#ff9f2e', 16, 190, 5, 0.6); }
  if (event === 'shield') { if (near) sfx.shield(); burst(kart.x, kart.y, '#6fd3e7', 14, 130, 4, 0.7); }
  if (event === 'ink') { if (near) sfx.ink(); }
  if (event === 'firefly') { if (near) sfx.firefly(); burst(kart.x, kart.y, '#ffe066', 12, 150, 4, 0.6); }
}

function aiMaybeUseItem(kart, dt) {
  if (!kart.item || kart.spin > 0) return;
  kart.itemTimer -= dt;
  if (kart.itemTimer > 0) return;
  const player = state.karts[0];
  let fire = false;
  if (kart.item === 'bubble') fire = true;
  if (kart.item === 'ember') fire = Math.abs(kart.steerVis) < 0.55;
  if (kart.item === 'ink') {
    fire = state.karts.some(o => o !== kart && kart.progress - o.progress > 0 && kart.progress - o.progress < 26);
  }
  if (kart.item === 'firefly') {
    fire = state.karts.some(o => o !== kart && o.progress - kart.progress > 2 && o.progress - kart.progress < 130);
  }
  if (fire || kart.itemTimer < -4) {
    const event = useItem(kart, state);
    if (event) announceItemEvent(event, kart);
    kart.itemTimer = 2.5 + Math.random() * 3.5;
    void player;
  }
}

function stepRace(dt) {
  state.raceTime += dt;
  const player = state.karts[0];
  const sub = 2, h = dt / sub;
  for (let s = 0; s < sub; s++) {
    for (const kart of state.karts) {
      const input = kart.isPlayer
        ? playerInput()
        : aiInput(kart, player, h, state.raceTime);
      const events = stepKart(kart, input, h, state.raceTime);
      for (const event of events) {
        if (event === 'miniTurbo' && kart.isPlayer) { sfx.miniTurbo(); say('MINI-TURBO!', 1.1); }
        if (event === 'lap' && kart.isPlayer && !kart.finished) {
          if (kart.lap === LAPS_TOTAL) { say('FINAL LAP!', 2.4); sfx.lap(); }
          else if (kart.lap <= LAPS_TOTAL) { say(`LAP ${kart.lap}`, 1.8); sfx.lap(); }
        }
      }
    }
    collideKarts(state.karts);
  }
  for (const kart of state.karts) if (!kart.isPlayer) aiMaybeUseItem(kart, dt);

  // Item boxes: touch to draw, respawn after six seconds.
  for (const box of state.boxes) {
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const kart of state.karts) {
      if (kart.item || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 36) {
        kart.item = drawItem(kart.place, state.karts.length);
        kart.itemTimer = 1.2 + Math.random() * 2.4;
        box.taken = 6;
        burst(box.x, box.y, '#ffd97a', 18, 180, 4.5, 0.65);
        if (kart.isPlayer) {
          sfx.pickup();
          say(`${ITEMS[kart.item].icon} ${ITEMS[kart.item].label}!`, 1.7);
        }
        break;
      }
    }
  }
  // Boost pads.
  for (const kart of state.karts) {
    for (const pad of BOOST_PADS) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 48 && kart.boost < 0.45 && kart.spin <= 0) {
        kart.boost = 0.95;
        burst(kart.x, kart.y, '#ffb347', 12, 170, 4, 0.5);
        if (kart.isPlayer) { sfx.boost(); say('BOOST PAD!', 1.0); }
      }
    }
  }
  const hazardEvents = [];
  stepHazards(state, dt, hazardEvents);
  for (const { type, kart } of hazardEvents) {
    if (type === 'spin') {
      burst(kart.x, kart.y, '#ffe066', 20, 200, 4.5, 0.8);
      if (kart.isPlayer) { sfx.spin(); say('SPUN OUT!', 1.6); }
      else if (Math.hypot(kart.x - player.x, kart.y - player.y) < 650) sfx.spin();
    }
    if (type === 'block') {
      burst(kart.x, kart.y, '#6fd3e7', 16, 170, 4, 0.6);
      if (kart.isPlayer) { sfx.block(); say('BUBBLE SAVED YOU!', 1.6); }
    }
  }
  // Ambient particles: drift sparks, boost trail, grass dust, seeker glow.
  for (const kart of state.karts) {
    const backX = kart.x - Math.cos(kart.heading) * 24;
    const backY = kart.y - Math.sin(kart.heading) * 24;
    if (kart.drifting && Math.random() < 0.85) {
      state.particles.push({
        x: backX, y: backY, vx: -kart.vx * 0.25 + (Math.random() - 0.5) * 90,
        vy: -kart.vy * 0.25 + (Math.random() - 0.5) * 90,
        life: 0.4, maxLife: 0.4,
        color: kart.driftCharge > 0.55 ? '#ff9f2e' : '#6fd3e7', size: 4.2, grow: false,
      });
    }
    if (kart.boost > 0 && Math.random() < 0.8) {
      state.particles.push({
        x: backX, y: backY, vx: -kart.vx * 0.35, vy: -kart.vy * 0.35,
        life: 0.45, maxLife: 0.45, color: '#ffb347', size: 6, grow: true,
      });
    }
    if (kart.offroad && speedOf(kart) > 120 && Math.random() < 0.6) {
      state.particles.push({
        x: backX, y: backY, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 70 - 24,
        life: 0.7, maxLife: 0.7, color: '#9db98a', size: 6, grow: true,
      });
    }
    if (kart.spin > 0 && Math.random() < 0.7) {
      const a = elapsed * 9 + kart.i;
      state.particles.push({
        x: kart.x + Math.cos(a) * 26, y: kart.y - 22 + Math.sin(a) * 7,
        vx: 0, vy: -18, life: 0.4, maxLife: 0.4, color: '#ffe066', size: 3.6, grow: false,
      });
    }
  }
  for (const seeker of state.seekers) {
    state.particles.push({
      x: seeker.x, y: seeker.y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
      life: 0.5, maxLife: 0.5, color: '#ffe9a8', size: 4, grow: true,
    });
  }
  updatePlaces();
  // Finish line: laps complete once progress passes start + laps * loop.
  for (const kart of state.karts) {
    if (!kart.finished && kart.progress >= START_INDEX + LAPS_TOTAL * TRACK_N) {
      kart.finished = ++state.finishOrder;
      kart.finishTime = state.raceTime;
      burst(kart.x, kart.y, '#ffd97a', 42, 260, 5, 1.1);
      burst(kart.x, kart.y, kart.paint.body, 30, 220, 5, 1.0);
      if (kart.isPlayer) {
        updatePlaces();
        state.phase = 'results';
        sfx.finish(kart.place === 1);
        engineSound(0, false);
      } else if (kart.finished === 1) {
        say(`${kart.name} finishes first — chase them down!`, 2.6);
      }
    }
  }
}

function stepParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-2.2 * dt);
    p.vy *= Math.exp(-2.2 * dt);
  }
  state.particles = state.particles.filter(p => p.life > 0);
}

function followCamera(dt) {
  const player = state.karts[0];
  if (state.phase === 'title') {
    camera.x = Math.sin(elapsed * 0.11) * 260;
    camera.y = Math.cos(elapsed * 0.09) * 190 - 40;
    camera.zoom += (0.56 - camera.zoom) * Math.min(1, dt * 2);
    return;
  }
  const lead = 0.34;
  const tx = player.x + player.vx * lead;
  const ty = player.y + player.vy * lead;
  const ease = Math.min(1, dt * 4.2);
  camera.x += (tx - camera.x) * ease;
  camera.y += (ty - camera.y) * ease;
  const targetZoom = state.phase === 'countdown' ? 0.8 : 0.94 - Math.min(0.14, speedOf(player) / 4200);
  camera.zoom += (targetZoom - camera.zoom) * Math.min(1, dt * 2.4);
}

function startCountdown() {
  initAudio();
  resetRace();
  state.phase = 'countdown';
  state.countdown = 3.6;
  state.lastCountBeep = 99;
  state.paused = false;
}

// ---- Screenshot staging (?shot=grid|race|drift|finish) ------------------
// Deterministic scenes so the entry's screenshots show the real game at its
// most complete: grid, mid-race pack with items, a drift, and the results.
function stageShot(name) {
  resetRace();
  const put = (kart, index, lane, lap, speed) => {
    const p = roadPoint(index, lane);
    const s = sampleAt(index);
    kart.x = p.x; kart.y = p.y;
    kart.heading = Math.atan2(s.ty, s.tx);
    kart.vx = s.tx * speed; kart.vy = s.ty * speed;
    kart.fSpeed = speed;
    kart.progress = START_INDEX + (lap - 1) * TRACK_N + ((index - START_INDEX + TRACK_N) % TRACK_N);
    kart.lastIndex = ((index % TRACK_N) + TRACK_N) % TRACK_N;
    kart.lap = lap;
  };
  if (name === 'grid') {
    state.phase = 'countdown';
    state.countdown = 2.4;
    camera.x = state.karts[0].x + 130;
    camera.y = state.karts[0].y - 30;
    camera.zoom = 0.78;
  } else if (name === 'drift') {
    state.phase = 'race';
    state.raceTime = 121.6;
    const spots = [[196, -0.3], [188, 0.45], [181, -0.5], [174, 0.2], [166, -0.2], [158, 0.5], [150, -0.45], [142, 0.1]];
    state.karts.forEach((kart, i) => put(kart, spots[i][0], spots[i][1], 3, 330 - i * 12));
    const player = state.karts[0];
    put(player, 181, -0.15, 3, 356);
    player.heading += 0.52;
    player.drifting = 1;
    player.driftCharge = 0.85;
    player.steerVis = 1;
    player.item = 'ember';
    state.karts[2].shield = 8;
    state.karts[4].spin = 0.8;
    state.slicks.push({ x: roadPoint(172, 0.35).x, y: roadPoint(172, 0.35).y, owner: 3, age: 2, life: 26 });
    for (let i = 0; i < 46; i++) {
      state.particles.push({
        x: player.x - 26 - Math.random() * 66, y: player.y + 14 + (Math.random() - 0.5) * 44,
        vx: -60, vy: 30, life: 0.32, maxLife: 0.4,
        color: i % 3 ? '#ff9f2e' : '#6fd3e7', size: 4.4, grow: false,
      });
    }
    say('MINI-TURBO READY!', 3);
    updatePlaces();
    camera.x = player.x + 60; camera.y = player.y - 40; camera.zoom = 0.92;
  } else if (name === 'finish') {
    state.phase = 'results';
    state.raceTime = 148.2;
    const times = [148.2, 150.7, 152.1, 154.9, 156.3, 159.8, 162.4, 166.0];
    state.karts.forEach((kart, i) => {
      put(kart, START_INDEX + 26 - i * 9, (i % 2 ? 0.4 : -0.4), 3, 240);
      kart.finished = i + 1;
      kart.finishTime = times[i];
      kart.progress = START_INDEX + LAPS_TOTAL * TRACK_N - i * 9;
    });
    updatePlaces();
    camera.x = state.karts[0].x; camera.y = state.karts[0].y; camera.zoom = 0.85;
  } else { // race — the cover: pack at speed, boxes ahead, lap 2 on the HUD
    state.phase = 'race';
    state.raceTime = 74.3;
    const spots = [[104, 0.35], [97, -0.45], [92, 0.1], [87, -0.55], [82, 0.5], [76, -0.15], [70, 0.4], [64, -0.4]];
    state.karts.forEach((kart, i) => put(kart, spots[(i + 3) % 8][0], spots[(i + 3) % 8][1], 2, 368 - i * 9));
    const player = state.karts[0];
    put(player, 87, -0.1, 2, 384);
    player.item = 'firefly';
    player.boost = 0.7;
    state.karts[1].shield = 9;
    state.seekers.push({
      x: roadPoint(99, 0.1).x, y: roadPoint(99, 0.1).y,
      vx: 300, vy: -160, owner: 5, target: state.karts[3], age: 1, life: 7,
    });
    say('LAP 2', 3);
    updatePlaces();
    camera.x = player.x + 90; camera.y = player.y - 60; camera.zoom = 0.9;
  }
}

// ---- Input ---------------------------------------------------------------
window.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  keys.add(key === ' ' ? 'space' : key);
  initAudio();
  if (key === ' ' && !event.repeat) firePlayerItem();
  if (key === 'enter' && state.phase === 'title') startCountdown();
  if (key === 'r' && (state.phase === 'results' || state.paused)) startCountdown();
  if ((key === 'p' || key === 'escape') && state.phase === 'race') state.paused = !state.paused;
  if (key === 'm' && !event.repeat) say(setMuted(!isMuted()) ? 'SOUND OFF' : 'SOUND ON', 1.2);
});
window.addEventListener('keyup', event => {
  const key = event.key.toLowerCase();
  keys.delete(key === ' ' ? 'space' : key);
});
canvas.addEventListener('pointerdown', event => {
  initAudio();
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width * VIEW_W;
  const y = (event.clientY - rect.top) / rect.height * VIEW_H;
  if (state.phase === 'title') { startCountdown(); return; }
  if (state.phase === 'results') { startCountdown(); return; }
  if (state.paused) { state.paused = false; return; }
  // The item slot, bottom-right.
  if (x > VIEW_W - 150 && y > VIEW_H - 150) firePlayerItem();
});

// ---- Main loop -------------------------------------------------------------
let lastStamp = performance.now();
function frame(stamp) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, (stamp - lastStamp) / 1000 || 0.016);
  lastStamp = stamp;
  elapsed += dt;
  if (!SHOT && !state.paused) {
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      const beep = Math.ceil(state.countdown);
      if (beep !== state.lastCountBeep && beep >= 0 && beep <= 3) {
        state.lastCountBeep = beep;
        sfx.countBeep(beep === 0);
      }
      if (state.countdown <= -0.55) {
        state.phase = 'race';
        say('GO!', 1.2);
      }
    } else if (state.phase === 'race') {
      stepRace(dt);
    }
    stepParticles(dt);
    if (state.messageT > 0) state.messageT -= dt;
    followCamera(dt);
    const player = state.karts[0];
    engineSound(Math.min(1, Math.abs(player.fSpeed || 0) / 430), state.phase === 'race');
    musicStep(dt, state.phase === 'race');
  }
  drawWorld(ctx, state, camera, elapsed);
  if (state.phase === 'race' || state.phase === 'countdown') drawHud(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state, elapsed);
  if (state.phase === 'countdown') drawCountdown(ctx, Math.max(0, state.countdown));
  if (state.phase === 'results') { drawHud(ctx, state); drawResults(ctx, state); }
  if (state.paused) drawPaused(ctx);
}

resetRace();
if (SHOT) stageShot(SHOT);
else state.phase = 'title';
requestAnimationFrame(frame);

// A tiny handle for curious racers in the console.
window.lanternLoop = { state, startCountdown, ordinal };
