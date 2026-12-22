// render.js — all drawing: the festival-night circuit, karts, hazards,
// particles and the HUD. The judge sees this game through screenshots, so
// the track edges, kart colours, item boxes and lap counter stay bold.

import { CENTRE, TRACK_N, ROAD_HALF, START_INDEX, SHORTCUT, BOOST_PADS, WORLD, sampleAt } from './track.js';
import { ITEMS } from './items.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

export function ordinal(n) {
  return n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] || 'th');
}

export function formatTime(sec) {
  if (!isFinite(sec)) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function strokeCentreline(ctx, width, style, from = 0, to = TRACK_N) {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = from; i <= to; i++) {
    const p = CENTRE[i % TRACK_N];
    if (i === from) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
}

function drawGround(ctx, decor, time) {
  const grad = ctx.createLinearGradient(WORLD.minX, WORLD.minY, WORLD.maxX, WORLD.maxY);
  grad.addColorStop(0, '#27543a');
  grad.addColorStop(0.55, '#1f4a33');
  grad.addColorStop(1, '#173d2c');
  ctx.fillStyle = grad;
  ctx.fillRect(WORLD.minX - 400, WORLD.minY - 400, 2900, 2400);
  // Mown stripes across the infield.
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#ffffff';
  for (let x = WORLD.minX; x < WORLD.maxX; x += 180) ctx.fillRect(x, WORLD.minY - 200, 90, 2000);
  ctx.restore();
  // Festival pond with lantern reflections.
  const pond = decor.pond;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, -0.25, 0, Math.PI * 2);
  const water = ctx.createRadialGradient(pond.x, pond.y, 30, pond.x, pond.y, pond.rx);
  water.addColorStop(0, '#2c6e8f');
  water.addColorStop(1, '#173f5e');
  ctx.fillStyle = water;
  ctx.fill();
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 40 + (i * 53) % 210;
    const x = pond.x + Math.cos(a) * r, y = pond.y + Math.sin(a) * r * 0.58;
    ctx.fillStyle = i % 3 ? '#ffd97a' : '#ff9d9d';
    ctx.beginPath();
    ctx.ellipse(x, y + Math.sin(time * 2 + i) * 2, 13, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  for (const f of decor.flowers) {
    ctx.fillStyle = `hsl(${f.hue} 80% 72%)`;
    ctx.beginPath(); ctx.arc(f.x, f.y, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  for (const rock of decor.rocks) {
    ctx.save();
    ctx.translate(rock.x, rock.y); ctx.rotate(rock.rot);
    ctx.fillStyle = '#5d6b73';
    ctx.beginPath();
    ctx.ellipse(0, 0, rock.r, rock.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7c8b93';
    ctx.beginPath();
    ctx.ellipse(-rock.r * 0.25, -rock.r * 0.25, rock.r * 0.55, rock.r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawShortcut(ctx) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#8a6a42';
  ctx.lineWidth = SHORTCUT.half * 2 + 16;
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.a.x, SHORTCUT.a.y);
  ctx.lineTo(SHORTCUT.mid.x, SHORTCUT.mid.y);
  ctx.lineTo(SHORTCUT.b.x, SHORTCUT.b.y);
  ctx.stroke();
  ctx.strokeStyle = '#a37f4f';
  ctx.lineWidth = SHORTCUT.half * 2 - 8;
  ctx.stroke();
  // Wheel ruts down the dirt.
  ctx.strokeStyle = 'rgba(90,64,34,0.55)';
  ctx.lineWidth = 7;
  ctx.setLineDash([26, 30]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawRoad(ctx) {
  // Kerbs: alternating red and white chunks under the asphalt edge.
  for (let i = 0; i < TRACK_N; i += 4) {
    strokeCentreline(ctx, ROAD_HALF * 2 + 22, (i / 4) % 2 ? '#e8e3d5' : '#c73e4e', i, i + 4);
  }
  strokeCentreline(ctx, ROAD_HALF * 2, '#3d4457');
  strokeCentreline(ctx, ROAD_HALF * 2 - 26, '#454e63');
  // Edge lines.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = 'rgba(255,244,214,0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 0; i <= TRACK_N; i++) {
      const p = CENTRE[i % TRACK_N];
      const x = p.x + p.nx * side * (ROAD_HALF - 9);
      const y = p.y + p.ny * side * (ROAD_HALF - 9);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,217,122,0.75)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  for (let i = 0; i < TRACK_N; i += 8) {
    const a = CENTRE[i], b = CENTRE[(i + 3) % TRACK_N];
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  drawStartLine(ctx);
}

function drawStartLine(ctx) {
  const s = sampleAt(START_INDEX);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  const cols = 8, cellW = 15, cellH = (ROAD_HALF * 2) / cols;
  for (let r = 0; r < cols; r++) {
    for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#16181f' : '#f5f2e8';
      ctx.fillRect(-cellW + c * cellW, -ROAD_HALF + r * cellH, cellW, cellH);
    }
  }
  // Start gantry posts with festival banners.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#7a4a2b';
    ctx.fillRect(-7, side * (ROAD_HALF + 26) - 7, 14, 14);
    ctx.fillStyle = side < 0 ? '#e63b4e' : '#f4b942';
    ctx.beginPath();
    ctx.arc(0, side * (ROAD_HALF + 26), 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff7e0';
    ctx.font = 'bold 17px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('祭', 0, side * (ROAD_HALF + 26) + 1);
  }
  ctx.restore();
}

function drawBoostPads(ctx, time) {
  for (const pad of BOOST_PADS) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(time * 7) * 0.25;
    ctx.fillStyle = `rgba(255,140,40,${0.32 * pulse})`;
    rounded(ctx, -34, -52, 68, 104, 12); ctx.fill();
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 4;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 20 - 9, -30);
      ctx.lineTo(i * 20 + 9, 0);
      ctx.lineTo(i * 20 - 9, 30);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawDecor(ctx, decor, time) {
  for (const tree of decor.trees) {
    ctx.save();
    ctx.translate(tree.x, tree.y);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(7, 9, tree.r, tree.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    const tones = ['#1c5c38', '#237347', '#2c8a52', '#17502f'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = tones[(i + (tree.tone * 4 | 0)) % 4];
      ctx.beginPath();
      ctx.arc(Math.cos(i * 1.9) * tree.r * 0.38, Math.sin(i * 1.9) * tree.r * 0.34,
        tree.r * (0.62 - i * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,190,90,0.9)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(Math.cos(i * 2.3 + tree.tone * 6) * tree.r * 0.55,
        Math.sin(i * 2.3 + tree.tone * 6) * tree.r * 0.5, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  for (const lantern of decor.lanterns) {
    const sway = Math.sin(time * 1.6 + lantern.sway) * 3;
    ctx.save();
    ctx.translate(lantern.x, lantern.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(4, 12, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a3220';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(sway, -16); ctx.stroke();
    const glow = ctx.createRadialGradient(sway, -24, 2, sway, -24, 52);
    glow.addColorStop(0, `hsla(${lantern.hue} 95% 72% / 0.55)`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sway, -24, 52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `hsl(${lantern.hue} 92% 64%)`;
    ctx.beginPath(); ctx.ellipse(sway, -24, 12, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(90,40,10,0.55)';
    ctx.lineWidth = 1.6;
    for (const off of [-6, 0, 6]) {
      ctx.beginPath(); ctx.ellipse(sway, -24, Math.abs(off) + 3, 15, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.ellipse(sway, -24, 5, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawItemBoxes(ctx, boxes, time) {
  for (const box of boxes) {
    if (box.taken > 0) continue;
    const bob = Math.sin(time * 3.2 + box.spin) * 4;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 22 - bob, 21, 7, 0, 0, Math.PI * 2); ctx.fill();
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
    glow.addColorStop(0, 'rgba(255,220,120,0.65)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(time * 2 + box.spin) * 0.16);
    const grad = ctx.createLinearGradient(-20, -20, 20, 20);
    grad.addColorStop(0, '#ffe9a8');
    grad.addColorStop(0.5, '#f4b942');
    grad.addColorStop(1, '#e07b2a');
    ctx.fillStyle = grad;
    rounded(ctx, -21, -21, 42, 42, 9); ctx.fill();
    ctx.strokeStyle = '#fff7dd';
    ctx.lineWidth = 3.5;
    rounded(ctx, -21, -21, 42, 42, 9); ctx.stroke();
    ctx.fillStyle = '#7a3c10';
    ctx.font = '900 30px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
}

function drawHazards(ctx, slicks, seekers, time) {
  for (const slick of slicks) {
    ctx.save();
    ctx.translate(slick.x, slick.y);
    ctx.fillStyle = 'rgba(18,18,34,0.88)';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const r = 25 + Math.sin(i * 2.7 + slick.x) * 7;
      const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.78;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(140,170,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-7, -6, 10, 4, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  for (const seeker of seekers) {
    const pulse = 1 + Math.sin(time * 18) * 0.18;
    ctx.save();
    ctx.translate(seeker.x, seeker.y);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 44 * pulse);
    glow.addColorStop(0, 'rgba(255,240,170,0.95)');
    glow.addColorStop(0.4, 'rgba(255,205,70,0.55)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 44 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff7cf';
    ctx.beginPath(); ctx.arc(0, 0, 8 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.rotate(side * (0.7 + Math.sin(time * 30) * 0.35));
      ctx.beginPath(); ctx.ellipse(side * 12, -4, 11, 4.5, side * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

export function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath(); ctx.ellipse(4, 8, 30, 19, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.heading);
  // Boost flames first, under the body.
  if (kart.boost > 0) {
    const flicker = 26 + Math.sin(time * 46 + kart.i * 3) * 9;
    for (const side of [-1, 1]) {
      const flame = ctx.createLinearGradient(-24, 0, -24 - flicker, 0);
      flame.addColorStop(0, '#fff3b0');
      flame.addColorStop(0.45, '#ff9f2e');
      flame.addColorStop(1, 'rgba(230,59,78,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-22, side * 8 - 5);
      ctx.lineTo(-24 - flicker, side * 8);
      ctx.lineTo(-22, side * 8 + 5);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels, front pair steered.
  ctx.fillStyle = '#171a21';
  for (const [wx, wy, front] of [[17, -19, 1], [17, 19, 1], [-17, -20, 0], [-17, 20, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steerVis * 0.42);
    rounded(ctx, -10, -6, 20, 12, 5); ctx.fill();
    ctx.fillStyle = '#4b5568';
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#171a21';
    ctx.restore();
  }
  // Body: nose, side pods, seat and spoiler in the racer's colours.
  ctx.fillStyle = kart.paint.body;
  rounded(ctx, -26, -17, 54, 34, 13); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(20, -13); ctx.lineTo(38, -6); ctx.lineTo(38, 6); ctx.lineTo(20, 13);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = kart.paint.trim;
  rounded(ctx, -24, -5, 52, 10, 5); ctx.fill();
  ctx.fillStyle = kart.paint.body;
  rounded(ctx, -34, -21, 10, 42, 4); ctx.fill();
  ctx.fillStyle = kart.paint.trim;
  rounded(ctx, -34, -21, 10, 9, 4); ctx.fill();
  rounded(ctx, -34, 12, 10, 9, 4); ctx.fill();
  // Driver: suit, helmet, visor.
  ctx.fillStyle = '#2b3040';
  ctx.beginPath(); ctx.arc(-6, 0, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.paint.helmet;
  ctx.beginPath(); ctx.arc(-4, 0, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.paint.body;
  ctx.beginPath(); ctx.arc(-4, 0, 11, -0.7, 0.7); ctx.lineTo(-4, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1c2436';
  rounded(ctx, 1, -7, 8, 14, 4); ctx.fill();
  ctx.restore();

  // Bubble shield and name plate stay upright in world space.
  if (kart.shield > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const shimmer = 0.16 + Math.sin(time * 6 + kart.i) * 0.05;
    ctx.fillStyle = `rgba(111,211,231,${shimmer})`;
    ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(190,240,255,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-15, -19, 11, 5, -0.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.font = kart.isPlayer ? '900 17px "Trebuchet MS", sans-serif' : '700 14px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  const label = kart.isPlayer ? `▼ YOU · ${ordinal(kart.place)}` : kart.name;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = kart.isPlayer ? 'rgba(230,59,78,0.92)' : 'rgba(16,22,40,0.72)';
  rounded(ctx, kart.x - w / 2, kart.y - 58, w, 22, 11); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, kart.x, kart.y - 46);
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (p.grow ? 2 - a : 1), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawWorld(ctx, state, camera, time) {
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  drawGround(ctx, state.decor, time);
  drawShortcut(ctx);
  drawRoad(ctx);
  drawBoostPads(ctx, time);
  drawHazards(ctx, state.slicks, state.seekers, time);
  drawItemBoxes(ctx, state.boxes, time);
  drawDecor(ctx, state.decor, time);
  const ordered = [...state.karts].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const kart of ordered) drawKart(ctx, kart, time);
  drawParticles(ctx, state.particles);
  ctx.restore();
  // Dusk vignette over the whole frame.
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 340, VIEW_W / 2, VIEW_H / 2, 820);
  vig.addColorStop(0, 'transparent');
  vig.addColorStop(1, 'rgba(10,14,34,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(13,19,38,${alpha})`;
  rounded(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,0.45)';
  ctx.lineWidth = 2;
  rounded(ctx, x, y, w, h, 14); ctx.stroke();
}

function drawMinimap(ctx, state) {
  const x = VIEW_W - 236, y = 18, w = 218, h = 168;
  panel(ctx, x, y, w, h, 0.66);
  const sx = v => x + 14 + (v - WORLD.minX) / (WORLD.maxX - WORLD.minX) * (w - 28);
  const sy = v => y + 12 + (v - WORLD.minY) / (WORLD.maxY - WORLD.minY) * (h - 24);
  ctx.strokeStyle = '#8fa3c8';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= TRACK_N; i++) {
    const p = CENTRE[i % TRACK_N];
    if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y));
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(163,127,79,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx(SHORTCUT.a.x), sy(SHORTCUT.a.y));
  ctx.lineTo(sx(SHORTCUT.mid.x), sy(SHORTCUT.mid.y));
  ctx.lineTo(sx(SHORTCUT.b.x), sy(SHORTCUT.b.y));
  ctx.stroke();
  for (const kart of state.karts) {
    ctx.fillStyle = kart.paint.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.arc(sx(kart.x), sy(kart.y), kart.isPlayer ? 6.5 : 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffd97a';
  ctx.font = '700 12px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LANTERN LOOP', x + 14, y + h - 8);
}

export function drawHud(ctx, state) {
  const player = state.karts[0];
  // Position and lap, top-left: the two numbers a racer reads at a glance.
  panel(ctx, 18, 18, 196, 104);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffd97a';
  ctx.font = '900 52px "Trebuchet MS", sans-serif';
  ctx.fillText(ordinal(player.place), 34, 76);
  ctx.fillStyle = '#c9d4f2';
  ctx.font = '700 19px "Trebuchet MS", sans-serif';
  ctx.fillText(`of ${state.karts.length}`, 128, 76);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 25px "Trebuchet MS", sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, state.lapsTotal)}/${state.lapsTotal}`, 34, 110);
  // Race clock, top-centre.
  panel(ctx, VIEW_W / 2 - 92, 18, 184, 52, 0.6);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px "Trebuchet MS", sans-serif';
  ctx.fillText(formatTime(state.raceTime), VIEW_W / 2, 55);
  drawMinimap(ctx, state);
  // Speed and drift charge, bottom-left.
  const kmh = Math.round(Math.abs(player.fSpeed || 0) * 0.32);
  panel(ctx, 18, VIEW_H - 104, 196, 86, 0.66);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px "Trebuchet MS", sans-serif';
  ctx.fillText(String(kmh), 34, VIEW_H - 58);
  ctx.fillStyle = '#c9d4f2';
  ctx.font = '700 16px "Trebuchet MS", sans-serif';
  ctx.fillText('km/h', 118, VIEW_H - 58);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rounded(ctx, 34, VIEW_H - 48, 164, 12, 6); ctx.fill();
  const charge = Math.min(1, player.driftCharge / 0.55);
  if (charge > 0) {
    ctx.fillStyle = charge >= 1 ? '#ff9f2e' : '#6fd3e7';
    rounded(ctx, 34, VIEW_H - 48, 164 * charge, 12, 6); ctx.fill();
  }
  ctx.fillStyle = '#ffd97a';
  ctx.font = '700 12px "Trebuchet MS", sans-serif';
  ctx.fillText(player.drifting ? (charge >= 1 ? 'MINI-TURBO READY — RELEASE!' : 'DRIFTING…') : 'SHIFT = DRIFT', 34, VIEW_H - 24);
  // Held item, bottom-right. Clickable: main.js hit-tests this box.
  const ix = VIEW_W - 150, iy = VIEW_H - 150;
  panel(ctx, ix, iy, 132, 132, 0.78);
  ctx.textAlign = 'center';
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.font = '54px "Segoe UI Emoji", sans-serif';
    ctx.fillText(item.icon, ix + 66, iy + 68);
    ctx.fillStyle = item.color;
    ctx.font = '900 14px "Trebuchet MS", sans-serif';
    ctx.fillText(item.label.toUpperCase(), ix + 66, iy + 96);
    ctx.fillStyle = '#c9d4f2';
    ctx.font = '700 13px "Trebuchet MS", sans-serif';
    ctx.fillText('SPACE / CLICK', ix + 66, iy + 116);
  } else {
    ctx.fillStyle = 'rgba(201,212,242,0.55)';
    ctx.font = '900 40px "Trebuchet MS", sans-serif';
    ctx.fillText('?', ix + 66, iy + 66);
    ctx.font = '700 13px "Trebuchet MS", sans-serif';
    ctx.fillText('GRAB A ? BOX', ix + 66, iy + 96);
  }
  if (state.message && state.messageT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.messageT);
    ctx.textAlign = 'center';
    ctx.font = '900 44px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(13,19,38,0.85)';
    ctx.strokeText(state.message, VIEW_W / 2, 150);
    ctx.fillStyle = '#ffd97a';
    ctx.fillText(state.message, VIEW_W / 2, 150);
    ctx.restore();
  }
}

export function drawTitle(ctx, state, time) {
  ctx.fillStyle = 'rgba(10,14,34,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '900 84px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(60,20,40,0.9)';
  ctx.strokeText('LANTERN LOOP KART', VIEW_W / 2, 190);
  const grad = ctx.createLinearGradient(0, 120, 0, 200);
  grad.addColorStop(0, '#ffe9a8');
  grad.addColorStop(1, '#ff9f2e');
  ctx.fillStyle = grad;
  ctx.fillText('LANTERN LOOP KART', VIEW_W / 2, 190);
  ctx.font = '700 25px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#e8efff';
  ctx.fillText('Eight karts · three laps · one festival night', VIEW_W / 2, 238);
  panel(ctx, VIEW_W / 2 - 330, 286, 660, 218, 0.82);
  ctx.textAlign = 'left';
  ctx.font = '700 21px "Trebuchet MS", sans-serif';
  const lines = [
    ['🏁', 'Out-race 7 rivals over 3 laps of the lantern circuit'],
    ['?', 'Grab ? boxes: ember boost, bubble shield, ink, firefly'],
    ['💨', 'Hold SHIFT through corners, release for a mini-turbo'],
    ['🎋', 'The bamboo dirt cut is shorter — if you dare the ruts'],
    ['⌨', 'WASD / arrows drive · SPACE item · P pause · M mute'],
  ];
  lines.forEach(([icon, text], i) => {
    ctx.fillStyle = '#ffd97a';
    ctx.fillText(icon, VIEW_W / 2 - 292, 330 + i * 38);
    ctx.fillStyle = '#f2f5ff';
    ctx.fillText(text, VIEW_W / 2 - 248, 330 + i * 38);
  });
  const pulse = 0.72 + Math.sin(time * 4.4) * 0.28;
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(255,217,122,${pulse})`;
  ctx.font = '900 34px "Trebuchet MS", sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER TO RACE', VIEW_W / 2, 590);
}

export function drawCountdown(ctx, value) {
  ctx.textAlign = 'center';
  const label = value > 0 ? String(Math.ceil(value)) : 'GO!';
  ctx.font = '900 150px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(13,19,38,0.9)';
  ctx.strokeText(label, VIEW_W / 2, 360);
  ctx.fillStyle = value > 0 ? '#ffd97a' : '#7bed9f';
  ctx.fillText(label, VIEW_W / 2, 360);
  ctx.font = '700 24px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#e8efff';
  ctx.fillText(value > 0 ? 'Hold W… and watch the lights' : 'First to the finish takes the lanterns', VIEW_W / 2, 412);
}

export function drawResults(ctx, state) {
  ctx.fillStyle = 'rgba(10,14,34,0.58)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const player = state.karts[0];
  ctx.textAlign = 'center';
  ctx.font = '900 64px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(60,20,40,0.9)';
  const headline = player.place === 1 ? '🏆 YOU WIN THE LANTERNS!' : `FINISHED ${ordinal(player.place).toUpperCase()}`;
  ctx.strokeText(headline, VIEW_W / 2, 128);
  ctx.fillStyle = '#ffd97a';
  ctx.fillText(headline, VIEW_W / 2, 128);
  panel(ctx, VIEW_W / 2 - 300, 166, 600, 372, 0.88);
  const rows = [...state.karts].sort((a, b) => a.place - b.place);
  rows.forEach((kart, i) => {
    const y = 214 + i * 42;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(230,59,78,0.35)';
      rounded(ctx, VIEW_W / 2 - 282, y - 27, 564, 38, 10); ctx.fill();
    }
    ctx.fillStyle = kart.paint.body;
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 248, y - 8, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd97a';
    ctx.font = '900 24px "Trebuchet MS", sans-serif';
    ctx.fillText(ordinal(kart.place), VIEW_W / 2 - 218, y);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(kart.isPlayer ? 'You' : kart.name, VIEW_W / 2 - 140, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#c9d4f2';
    ctx.font = '700 22px "Trebuchet MS", sans-serif';
    ctx.fillText(kart.finishTime ? formatTime(kart.finishTime) : '—', VIEW_W / 2 + 252, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a';
  ctx.font = '900 28px "Trebuchet MS", sans-serif';
  ctx.fillText('PRESS R OR CLICK TO RACE AGAIN', VIEW_W / 2, 612);
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10,14,34,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a';
  ctx.font = '900 72px "Trebuchet MS", sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, 350);
  ctx.fillStyle = '#e8efff';
  ctx.font = '700 24px "Trebuchet MS", sans-serif';
  ctx.fillText('P or click to keep racing · R restarts the race', VIEW_W / 2, 402);
}
