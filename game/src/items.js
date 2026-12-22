// items.js — the festival item set. Boxes grant by race position (the back
// of the pack draws the comeback tools), and every item is readable at a
// glance: ember boost, bubble shield, ink slick, homing firefly.

export const ITEMS = {
  ember:   { label: 'Ember Boost',    icon: '🔥', color: '#ff7b39', blurb: 'A lantern-flame surge of speed.' },
  bubble:  { label: 'Bubble Shield',  icon: '🫧', color: '#6fd3e7', blurb: 'Blocks one hit, then pops.' },
  ink:     { label: 'Ink Slick',      icon: '🖤', color: '#3b3b58', blurb: 'Drop it behind you. Spins whoever touches it.' },
  firefly: { label: 'Firefly Seeker', icon: '✨', color: '#ffe066', blurb: 'Homes in on the kart ahead and spins it.' },
};

// Weighted draw: leaders mostly get defence, trailers get the fireworks.
export function drawItem(place, fieldSize, rnd = Math.random) {
  const back = (place - 1) / Math.max(1, fieldSize - 1);   // 0 leader .. 1 last
  const table = [
    ['ember', 34 + back * 10],
    ['bubble', 30 - back * 16],
    ['ink', 22 - back * 6],
    ['firefly', 4 + back * 34],
  ];
  let total = 0;
  for (const [, w] of table) total += w;
  let roll = rnd() * total;
  for (const [name, w] of table) { roll -= w; if (roll <= 0) return name; }
  return 'ember';
}

// Fire the held item. `world` carries the live slicks and seekers arrays and
// the kart list; returns a short event string for sound and particles.
export function useItem(kart, world) {
  const item = kart.item;
  if (!item || kart.spin > 0) return null;
  kart.item = null;
  if (item === 'ember') {
    kart.boost = Math.max(kart.boost, 2.1);
    return 'boost';
  }
  if (item === 'bubble') {
    kart.shield = 12;
    return 'shield';
  }
  if (item === 'ink') {
    const back = 34;
    world.slicks.push({
      x: kart.x - Math.cos(kart.heading) * back,
      y: kart.y - Math.sin(kart.heading) * back,
      owner: kart.i, age: 0, life: 26,
    });
    return 'ink';
  }
  if (item === 'firefly') {
    // Target the nearest kart ahead in race progress; if leading, it just
    // orbits off and fizzles (leading is its own reward).
    let target = null, bestGap = Infinity;
    for (const other of world.karts) {
      if (other === kart || other.finished) continue;
      const gap = other.progress - kart.progress;
      if (gap > 2 && gap < bestGap) { bestGap = gap; target = other; }
    }
    world.seekers.push({
      x: kart.x, y: kart.y, vx: Math.cos(kart.heading) * 260,
      vy: Math.sin(kart.heading) * 260,
      owner: kart.i, target, age: 0, life: 7,
    });
    return 'firefly';
  }
  return null;
}

// A hit lands unless a bubble eats it. One spin, exactly once.
export function hitKart(kart, byWhom) {
  if (kart.spin > 0 || kart.finished) return 'already';
  if (kart.shield > 0) { kart.shield = 0; return 'blocked'; }
  kart.spin = 1.15;
  kart.spinDir = byWhom && byWhom.x > kart.x ? -1 : 1;
  kart.boost = 0;
  kart.drifting = 0;
  kart.driftCharge = 0;
  return 'spun';
}

// Advance slicks and seekers; resolve touches. `events` collects
// {type, kart} so main.js can play sounds and bursts.
export function stepHazards(world, dt, events) {
  for (const slick of world.slicks) {
    slick.age += dt;
    for (const kart of world.karts) {
      if (kart.i === slick.owner && slick.age < 1.2) continue;
      if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < 30) {
        const result = hitKart(kart, slick);
        if (result !== 'already') {
          events.push({ type: result === 'blocked' ? 'block' : 'spin', kart });
          slick.life = 0;
        }
      }
    }
  }
  world.slicks = world.slicks.filter(s => s.age < s.life);

  for (const seeker of world.seekers) {
    seeker.age += dt;
    const target = seeker.target;
    if (target && !target.finished) {
      const want = Math.atan2(target.y - seeker.y, target.x - seeker.x);
      const now = Math.atan2(seeker.vy, seeker.vx);
      let diff = want - now;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turn = Math.max(-3.4 * dt, Math.min(3.4 * dt, diff));
      const speed = Math.min(620, Math.hypot(seeker.vx, seeker.vy) + 420 * dt);
      seeker.vx = Math.cos(now + turn) * speed;
      seeker.vy = Math.sin(now + turn) * speed;
      if (Math.hypot(target.x - seeker.x, target.y - seeker.y) < 34) {
        const result = hitKart(target, seeker);
        events.push({ type: result === 'blocked' ? 'block' : 'spin', kart: target });
        seeker.life = 0;
      }
    }
    seeker.x += seeker.vx * dt;
    seeker.y += seeker.vy * dt;
  }
  world.seekers = world.seekers.filter(s => s.age < s.life);
}
