// Ember Clash — canvas rendering.
// One clear job: draw everything — the painted arena, the two fighters in
// their poses, particles, projectiles, the HUD and every menu screen.

import { VIEW_W, VIEW_H, GROUND_Y, STAGE_LEFT, STAGE_RIGHT, FIGHTERS, FIGHTER_ORDER, clamp, lerp } from './config.js';
import { bodyWidth, bodyHeight } from './fighters.js';

// --- particles ---------------------------------------------------------------
export function makeParticles() {
  return [];
}

export function spawnSparks(particles, x, y, color, count, power) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (1 + Math.random() * 2.4) * (power || 1);
    particles.push({
      kind: 'spark', x, y,
      vx: Math.cos(angle) * speed * 3.2,
      vy: Math.sin(angle) * speed * 3.2 - 1.5,
      life: 14 + Math.floor(Math.random() * 10),
      maxLife: 24,
      color, size: 2 + Math.random() * 3,
    });
  }
}

export function spawnDust(particles, x, y, count) {
  for (let i = 0; i < count; i++) {
    particles.push({
      kind: 'dust', x: x + (Math.random() - 0.5) * 40, y: y - Math.random() * 6,
      vx: (Math.random() - 0.5) * 2.4, vy: -Math.random() * 1.2,
      life: 18 + Math.floor(Math.random() * 12), maxLife: 30,
      color: '#b8a58e', size: 3 + Math.random() * 4,
    });
  }
}

export function spawnEmbers(particles, x, y, count) {
  for (let i = 0; i < count; i++) {
    particles.push({
      kind: 'ember', x: x + (Math.random() - 0.5) * 16, y,
      vx: (Math.random() - 0.5) * 0.6, vy: -0.8 - Math.random() * 1.4,
      life: 40 + Math.floor(Math.random() * 30), maxLife: 70,
      color: Math.random() > 0.5 ? '#ff9a3c' : '#ff5a1e', size: 1.5 + Math.random() * 2,
    });
  }
}

export function stepParticles(particles) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    if (p.kind === 'spark') p.vy += 0.25;
    if (p.kind === 'dust') { p.vx *= 0.96; p.vy *= 0.96; }
    p.life--;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = alpha;
    if (p.kind === 'spark') {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    } else if (p.kind === 'dust') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// --- stage -------------------------------------------------------------------
function drawStage(ctx, time, shakeX, shakeY) {
  ctx.save();
  ctx.translate(shakeX, shakeY);

  // Dusk sky.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#1b1030');
  sky.addColorStop(0.45, '#4a1e3f');
  sky.addColorStop(0.75, '#8a3a2e');
  sky.addColorStop(1, '#2a1420');
  ctx.fillStyle = sky;
  ctx.fillRect(-20, -20, VIEW_W + 40, VIEW_H + 40);

  // Low ember sun.
  const sunX = 960, sunY = 250;
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190);
  glow.addColorStop(0, 'rgba(255,190,90,0.9)');
  glow.addColorStop(0.35, 'rgba(255,120,50,0.45)');
  glow.addColorStop(1, 'rgba(255,90,40,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
  ctx.fill();

  // Far city skyline (parallax layer 1).
  ctx.fillStyle = '#2c1830';
  const far = [[0, 420, 90, 180], [80, 380, 70, 220], [150, 440, 110, 160], [260, 400, 60, 200],
    [330, 450, 120, 150], [450, 390, 80, 210], [540, 440, 100, 160], [650, 410, 70, 190],
    [720, 450, 130, 150], [860, 400, 80, 200], [940, 450, 110, 150], [1060, 390, 90, 210], [1150, 440, 130, 160]];
  for (const [x, y, w, h] of far) ctx.fillRect(x, y, w, GROUND_Y - y + 40);
  // Windows on the far towers.
  ctx.fillStyle = 'rgba(255,200,110,0.5)';
  for (let i = 0; i < 90; i++) {
    const bx = (i * 137) % 1240 + 10;
    const by = 400 + ((i * 61) % 130);
    ctx.fillRect(bx, by, 4, 6);
  }

  // Near rooftops (parallax layer 2).
  ctx.fillStyle = '#1c0f22';
  const near = [[0, 500, 200, 120], [210, 530, 180, 90], [400, 505, 220, 115], [630, 535, 190, 85],
    [830, 510, 210, 110], [1050, 530, 230, 90]];
  for (const [x, y, w, h] of near) ctx.fillRect(x, y, w, GROUND_Y - y + 40);

  // Rooftop floor: stone tiles with a warm edge.
  const floor = ctx.createLinearGradient(0, GROUND_Y, 0, VIEW_H);
  floor.addColorStop(0, '#4d3a4a');
  floor.addColorStop(0.12, '#3a2c3c');
  floor.addColorStop(1, '#241a26');
  ctx.fillStyle = floor;
  ctx.fillRect(-20, GROUND_Y, VIEW_W + 40, VIEW_H - GROUND_Y + 20);
  ctx.strokeStyle = 'rgba(255,180,110,0.16)';
  ctx.lineWidth = 2;
  for (let x = STAGE_LEFT; x <= STAGE_RIGHT; x += 80) {
    ctx.beginPath(); ctx.moveTo(x, GROUND_Y); ctx.lineTo(x - 24, VIEW_H); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, GROUND_Y + 34); ctx.lineTo(VIEW_W, GROUND_Y + 34); ctx.stroke();
  ctx.fillStyle = 'rgba(255,150,70,0.25)';
  ctx.fillRect(-20, GROUND_Y - 4, VIEW_W + 40, 4);

  // Braziers at both ends of the stage, with live flame glow.
  drawBrazier(ctx, 116, GROUND_Y, time);
  drawBrazier(ctx, 1164, GROUND_Y, time);

  ctx.restore();
}

function drawBrazier(ctx, x, y, time) {
  const flicker = Math.sin(time * 0.3 + x) * 3;
  const glow = ctx.createRadialGradient(x, y - 46, 4, x, y - 46, 70);
  glow.addColorStop(0, 'rgba(255,150,50,0.5)');
  glow.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 70, y - 116, 140, 140);
  // Flame.
  ctx.fillStyle = '#ff7a1e';
  ctx.beginPath();
  ctx.moveTo(x - 12, y - 34);
  ctx.quadraticCurveTo(x - 16 - flicker, y - 62, x, y - 72 - flicker);
  ctx.quadraticCurveTo(x + 16 + flicker, y - 62, x + 12, y - 34);
  ctx.fill();
  ctx.fillStyle = '#ffd23c';
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 34);
  ctx.quadraticCurveTo(x - 8, y - 52, x, y - 58);
  ctx.quadraticCurveTo(x + 8, y - 52, x + 6, y - 34);
  ctx.fill();
  // Bowl and stand.
  ctx.fillStyle = '#241a26';
  ctx.fillRect(x - 18, y - 36, 36, 8);
  ctx.fillRect(x - 4, y - 28, 8, 28);
  ctx.fillRect(x - 14, y - 2, 28, 5);
}

// --- fighters ----------------------------------------------------------------
function limb(ctx, x, y, angle, len, width, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-width / 2, 0, width, len, width / 2);
  ctx.fill();
  ctx.restore();
}

function drawFighter(ctx, f, time) {
  const def = f.def;
  const bulk = def.bulk;
  const dir = f.facing;
  const hipY = f.y - 62 * bulk;
  const shoulderY = f.y - 112 * bulk;
  const headY = f.y - 132 * bulk;
  const bob = f.state === 'idle' ? Math.sin(f.idlePhase) * 2 : 0;
  const walkSwing = f.state === 'walk' ? Math.sin(f.walkPhase) * 0.5 : 0;

  ctx.save();
  ctx.translate(f.x, 0);
  ctx.scale(dir, 1);

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, f.y + 4, 42 * bulk, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  if (f.state === 'ko') {
    // Lying flat on the rooftop.
    ctx.translate(0, f.y - 14);
    ctx.rotate(-Math.PI / 2 + 0.12);
    ctx.translate(0, -f.y + 14);
  }

  const lean = f.state === 'hit' ? -0.28 : f.state === 'blockstun' ? -0.14 : f.state === 'dash' ? 0.22 : 0;
  ctx.translate(0, hipY + bob);
  ctx.rotate(lean);

  const legLen = 62 * bulk;
  const legW = 13 * bulk;
  const torsoW = 46 * bulk;
  const torsoH = 56 * bulk;

  // Legs. limb() draws downward from the hip; a small angle swings the leg
  // forward or back, and crouching bends both knees.
  const crouchBend = f.crouching ? 0.55 : 0;
  limb(ctx, -8 * bulk, 0, 0.14 + walkSwing + crouchBend, legLen, legW, def.dark);
  limb(ctx, 8 * bulk, 0, -0.14 - walkSwing - crouchBend, legLen, legW, def.dark);

  // Torso.
  ctx.fillStyle = def.color;
  ctx.beginPath();
  ctx.roundRect(-torsoW / 2, -torsoH, torsoW, torsoH, 12);
  ctx.fill();
  // Belt / sash.
  ctx.fillStyle = def.accent;
  ctx.fillRect(-torsoW / 2, -10, torsoW, 7);
  // Chest emblem: Bram's ember diamond, Kestrel's gale chevron.
  ctx.fillStyle = def.accent;
  if (f.def.id === 'bram') {
    ctx.beginPath();
    ctx.moveTo(0, -torsoH + 12); ctx.lineTo(10, -torsoH + 28); ctx.lineTo(0, -torsoH + 44); ctx.lineTo(-10, -torsoH + 28);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(-12, -torsoH + 18); ctx.lineTo(0, -torsoH + 30); ctx.lineTo(12, -torsoH + 18);
    ctx.lineTo(12, -torsoH + 26); ctx.lineTo(0, -torsoH + 38); ctx.lineTo(-12, -torsoH + 26);
    ctx.closePath(); ctx.fill();
  }

  // Head.
  const headR = 19 * bulk;
  const headYRel = -torsoH - headR + 4;
  ctx.fillStyle = def.skin;
  ctx.beginPath();
  ctx.arc(0, headYRel, headR, 0, Math.PI * 2);
  ctx.fill();
  // Hair / crest.
  ctx.fillStyle = def.color;
  if (f.def.id === 'bram') {
    // Ember topknot.
    ctx.beginPath();
    ctx.arc(0, headYRel - headR + 4, headR * 0.85, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4, headYRel - headR - 6); ctx.lineTo(4, headYRel - headR - 6); ctx.lineTo(0, headYRel - headR - 18);
    ctx.closePath(); ctx.fillStyle = def.accent; ctx.fill();
  } else {
    // Swept-back hair + headband.
    ctx.beginPath();
    ctx.arc(-2, headYRel - 4, headR * 0.9, Math.PI * 0.95, Math.PI * 1.95);
    ctx.fill();
    ctx.fillStyle = def.accent;
    ctx.fillRect(-headR, headYRel - 8, headR * 2, 5);
    // Scarf trailing behind.
    ctx.strokeStyle = def.accent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-headR * 0.6, headYRel + 6);
    ctx.quadraticCurveTo(-headR * 2.2, headYRel + 2 + Math.sin(time * 0.12) * 4, -headR * 3.1, headYRel + 10);
    ctx.stroke();
  }
  // Eye.
  ctx.fillStyle = '#1a0e08';
  ctx.fillRect(6, headYRel - 3, 5, 3);

  // Arms — pose depends on state.
  const armLen = 52 * bulk;
  const armW = 11 * bulk;
  const shoulderX = 0;
  const shoulderYRel = -torsoH + 10;
  let frontAngle = 0.5 + walkSwing * 0.4;
  let backAngle = -0.5 - walkSwing * 0.4;
  let frontLen = armLen;
  let backLen = armLen;

  if (f.attack) {
    const a = f.attack;
    if (a.move === 'light') {
      frontAngle = Math.PI / 2 - 0.15; // jab straight out
      frontLen = armLen + 14;
    } else if (a.move === 'heavy') {
      if (a.phase === 'startup') { frontAngle = -0.9; backAngle = -1.2; }
      else { frontAngle = Math.PI / 2 + 0.35; frontLen = armLen + 22; backAngle = Math.PI / 2 - 0.4; }
    } else if (a.move === 'special' || a.move === 'super') {
      frontAngle = Math.PI / 2 - 0.05; frontLen = armLen + 8;
      backAngle = Math.PI / 2 - 0.5;
    }
  } else if (f.blocking || f.state === 'blockstun') {
    frontAngle = Math.PI / 2 - 0.7; backAngle = Math.PI / 2 - 0.9;
    frontLen = armLen * 0.8; backLen = armLen * 0.8;
  } else if (f.state === 'hit') {
    frontAngle = -0.8; backAngle = -1.1;
  } else if (f.state === 'win') {
    frontAngle = -2.4; backAngle = -2.0; // fist raised
  }

  // Arms are drawn in a second pass below, after the torso, so the front arm
  // never hides behind the chest.
  ctx.restore();
  ctx.save();
  ctx.translate(f.x, 0);
  ctx.scale(dir, 1);
  ctx.translate(0, hipY + bob);
  ctx.rotate(lean);
  const sx = 0;
  const sy = shoulderYRel;
  drawArm(ctx, sx, sy, backAngle, backLen, armW, def.dark, bulk);
  drawArm(ctx, sx, sy, frontAngle, frontLen, armW, def.color, bulk);
  // Fist glow while a special/super is charging: at the front fist.
  if (f.attack && (f.attack.move === 'special' || f.attack.move === 'super')) {
    const gx = sx + Math.sin(frontAngle) * frontLen;
    const gy = sy + Math.cos(frontAngle) * frontLen;
    const glow = ctx.createRadialGradient(gx, gy, 2, gx, gy, 34);
    glow.addColorStop(0, def.projectileColor);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(gx, gy, 34, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawArm(ctx, sx, sy, angle, len, width, color, bulk) {
  // angle: 0 = arm hangs down, PI/2 = arm points straight forward.
  const ex = sx + Math.sin(angle) * len;
  const ey = sy + Math.cos(angle) * len;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  // Fist.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(ex, ey, width * 0.75, 0, Math.PI * 2);
  ctx.fill();
}

// --- projectiles ---------------------------------------------------------------
function drawProjectiles(ctx, projectiles) {
  for (const p of projectiles) {
    const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.radius * 2.2);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.35, p.color);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * 0.7, 0, Math.PI * 2);
    ctx.fill();
    // Motion streak.
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.x - Math.sign(p.vx) * p.radius * 2.4, p.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
}

// --- HUD -----------------------------------------------------------------------
function drawHealthBar(ctx, x, y, w, hp, color, flip) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 3, y - 3, w + 6, 26);
  ctx.fillStyle = '#3a0d0d';
  ctx.fillRect(x, y, w, 20);
  const frac = clamp(hp / 100, 0, 1);
  const filled = w * frac;
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, '#ffd23c');
  grad.addColorStop(0.6, color);
  grad.addColorStop(1, '#ff5a1e');
  ctx.fillStyle = grad;
  if (flip) ctx.fillRect(x + w - filled, y, filled, 20);
  else ctx.fillRect(x, y, filled, 20);
  // Damage flash line at the lost-health edge.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  if (flip) ctx.fillRect(x + w - filled - 2, y, 2, 20);
  else ctx.fillRect(x + filled, y, 2, 20);
}

function drawMeterBar(ctx, x, y, w, meter, color, flip) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, w + 4, 12);
  ctx.fillStyle = '#14202e';
  ctx.fillRect(x, y, w, 8);
  const frac = clamp(meter / 100, 0, 1);
  ctx.fillStyle = meter >= 100 ? '#ffe95e' : color;
  if (flip) ctx.fillRect(x + w - w * frac, y, w * frac, 8);
  else ctx.fillRect(x, y, w * frac, 8);
  if (meter >= 100) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = flip ? 'left' : 'right';
    ctx.fillText('SUPER READY', flip ? x - 4 : x + w + 4, y + 10);
  }
}

function drawHUD(ctx, game) {
  const [p1, p2] = game.fighters;
  const barW = 480;
  const y = 26;

  // Player 1 (left).
  ctx.textAlign = 'left';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(p1.def.name, 44, y + 18);
  ctx.font = '13px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(p1.def.title, 44, y + 38);
  drawHealthBar(ctx, 44, y + 46, barW, p1.hp, p1.def.color, false);
  drawMeterBar(ctx, 44, y + 76, barW, p1.meter, p1.def.accent, false);
  // Round pips.
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i < p1.roundsWon ? '#ffd23c' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(54 + i * 24, y + 104, 8, 0, Math.PI * 2); ctx.fill();
  }

  // Player 2 (right).
  ctx.textAlign = 'right';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(p2.def.name, VIEW_W - 44, y + 18);
  ctx.font = '13px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(p2.def.title, VIEW_W - 44, y + 38);
  drawHealthBar(ctx, VIEW_W - 44 - barW, y + 46, barW, p2.hp, p2.def.color, true);
  drawMeterBar(ctx, VIEW_W - 44 - barW, y + 76, barW, p2.meter, p2.def.accent, true);
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i < p2.roundsWon ? '#ffd23c' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(VIEW_W - 54 - i * 24, y + 104, 8, 0, Math.PI * 2); ctx.fill();
  }

  // Timer in the middle.
  const cx = VIEW_W / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.arc(cx, y + 52, 40, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, y + 52, 40, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = game.timeLeft <= 10 ? '#ff5a3c' : '#fff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.max(0, Math.ceil(game.timeLeft))), cx, y + 64);

  // Round label.
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText(`ROUND ${game.round}`, cx, y + 108);

  // Banner text (ROUND 1 / FIGHT! / K.O. / TIME UP / winner).
  if (game.banner) {
    const b = game.banner;
    const scale = b.scale || 1;
    ctx.save();
    ctx.translate(cx, 300);
    ctx.scale(scale, scale);
    ctx.globalAlpha = clamp(b.alpha, 0, 1);
    ctx.font = 'bold 84px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.strokeText(b.text, 0, 0);
    ctx.fillStyle = b.color || '#ffd23c';
    ctx.fillText(b.text, 0, 0);
    if (b.sub) {
      ctx.font = 'bold 26px Arial, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.strokeText(b.sub, 0, 44);
      ctx.fillText(b.sub, 0, 44);
    }
    ctx.restore();
  }
}

// --- menus ---------------------------------------------------------------------
function drawTitle(ctx, game, time) {
  ctx.fillStyle = 'rgba(10,5,16,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('T W O   P L A Y E R S  •  O N E   K E Y B O A R D', VIEW_W / 2, 150);
  ctx.font = 'bold 110px Arial, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.strokeText('EMBER CLASH', VIEW_W / 2, 270);
  const grad = ctx.createLinearGradient(0, 190, 0, 280);
  grad.addColorStop(0, '#ffe95e');
  grad.addColorStop(0.5, '#ff7a2a');
  grad.addColorStop(1, '#e8501e');
  ctx.fillStyle = grad;
  ctx.fillText('EMBER CLASH', VIEW_W / 2, 270);
  ctx.fillStyle = '#fff';
  ctx.font = '22px Arial, sans-serif';
  ctx.fillText('Two fighters. One rooftop. No mercy.', VIEW_W / 2, 320);

  const pulse = 0.6 + Math.sin(time * 0.08) * 0.4;
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 28px Arial, sans-serif';
  ctx.fillStyle = '#7ef0d4';
  ctx.fillText('PRESS ENTER OR CLICK TO FIGHT', VIEW_W / 2, 420);
  ctx.globalAlpha = 1;

  ctx.font = '16px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('P1 — A/D move · W jump · S block · F light · G heavy · H special', VIEW_W / 2, 500);
  ctx.fillText('P2 — ←/→ move · ↑ jump · ↓ block · K light · L heavy · ; special', VIEW_W / 2, 528);
  ctx.fillText('R restart · Esc pause · First to 2 rounds wins the match', VIEW_W / 2, 556);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '14px Arial, sans-serif';
  ctx.fillText('An original game — no copied characters, art or music.', VIEW_W / 2, 610);
}

function drawSelect(ctx, game, time) {
  ctx.fillStyle = 'rgba(10,5,16,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23c';
  ctx.font = 'bold 54px Arial, sans-serif';
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.lineWidth = 8;
  ctx.strokeText('CHOOSE YOUR FIGHTER', VIEW_W / 2, 110);
  ctx.fillText('CHOOSE YOUR FIGHTER', VIEW_W / 2, 110);

  const cardW = 380, cardH = 400, gap = 60;
  const x0 = VIEW_W / 2 - cardW - gap / 2;
  FIGHTER_ORDER.forEach((id, i) => {
    const def = FIGHTERS[id];
    const x = x0 + i * (cardW + gap);
    const y = 150;
    const pickedBy = game.selections[0] === id ? 1 : game.selections[1] === id ? 2 : 0;
    const hover = (game.selectHover === i);
    ctx.fillStyle = pickedBy ? def.color : 'rgba(20,12,28,0.9)';
    ctx.strokeStyle = hover || pickedBy ? def.accent : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = pickedBy ? 6 : 3;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, cardH, 18);
    ctx.fill();
    ctx.stroke();

    // Big fighter portrait: a standing figure drawn with the same renderer.
    const ghost = { def, x: x + cardW / 2, y: y + 300, facing: 1, state: 'idle', stateT: 0, idlePhase: time * 0.05 + i * 2, crouching: false, blocking: false, attack: null, walkPhase: 0 };
    drawFighter(ctx, ghost, time);

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.fillText(def.name, x + cardW / 2, y + 60);
    ctx.font = '17px Arial, sans-serif';
    ctx.fillStyle = def.accent;
    ctx.fillText(def.title, x + cardW / 2, y + 88);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '15px Arial, sans-serif';
    ctx.fillText(def.blurb, x + cardW / 2, y + 330);
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillText(def.id === 'bram' ? 'POWER ★★★★☆   SPEED ★★☆☆☆' : 'POWER ★★★☆☆   SPEED ★★★★★', x + cardW / 2, y + 356);

    if (pickedBy) {
      ctx.fillStyle = pickedBy === 1 ? '#7ef0d4' : '#ffb347';
      ctx.font = 'bold 22px Arial, sans-serif';
      ctx.fillText(pickedBy === 1 ? '◀ P1 READY' : 'P2 READY ▶', x + cardW / 2, y + cardH - 18);
    }
  });

  ctx.fillStyle = '#fff';
  ctx.font = '18px Arial, sans-serif';
  ctx.fillText('P1: A / D to choose, F to lock in      ·      P2: ← / → to choose, K to lock in', VIEW_W / 2, 610);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '15px Arial, sans-serif';
  ctx.fillText('Click a card to pick it. Both players must lock in to start.', VIEW_W / 2, 640);
}

function drawMatchEnd(ctx, game, time) {
  ctx.fillStyle = 'rgba(10,5,16,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const winner = game.fighters[game.matchWinner];
  ctx.textAlign = 'center';
  ctx.fillStyle = winner.def.accent;
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText('M A T C H   W I N N E R', VIEW_W / 2, 180);
  ctx.font = 'bold 96px Arial, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.strokeText(winner.def.name, VIEW_W / 2, 300);
  ctx.fillStyle = winner.def.color;
  ctx.fillText(winner.def.name, VIEW_W / 2, 300);
  ctx.fillStyle = '#fff';
  ctx.font = '24px Arial, sans-serif';
  ctx.fillText(`${winner.def.title} takes the rooftop, ${winner.roundsWon} rounds to ${game.fighters[1 - game.matchWinner].roundsWon}.`, VIEW_W / 2, 350);
  const pulse = 0.6 + Math.sin(time * 0.08) * 0.4;
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillStyle = '#7ef0d4';
  ctx.fillText('PRESS R OR ENTER FOR A REMATCH', VIEW_W / 2, 440);
  ctx.globalAlpha = 1;
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,4,12,0.7)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, 340);
  ctx.font = '20px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('Esc to resume · R to restart the match', VIEW_W / 2, 390);
}

// --- root draw -------------------------------------------------------------------
// A deterministic shake: the offset is a hash of the (frozen) game clock, so a
// captured frame renders identically every time instead of jittering with
// Math.random on each animation frame.
function hash01(n) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

export function render(ctx, game, time) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  const shake = game.shake || 0;
  const shakeX = shake > 0 ? (hash01(time * 2 + 1) - 0.5) * shake : 0;
  const shakeY = shake > 0 ? (hash01(time * 3 + 7) - 0.5) * shake * 0.6 : 0;

  drawStage(ctx, time, shakeX, shakeY);

  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawProjectiles(ctx, game.projectiles);
  // On the select screen the cards carry their own portraits; the stage
  // fighters behind them would poke out below the cards.
  if (game.phase !== 'select') {
    for (const f of game.fighters) drawFighter(ctx, f, time);
  }
  drawParticles(ctx, game.particles);
  ctx.restore();

  if (game.phase === 'fight' || game.phase === 'roundEnd' || game.phase === 'matchEnd' || game.phase === 'paused') {
    drawHUD(ctx, game);
  }
  if (game.phase === 'title') drawTitle(ctx, game, time);
  else if (game.phase === 'select') drawSelect(ctx, game, time);
  else if (game.phase === 'matchEnd') drawMatchEnd(ctx, game, time);
  else if (game.phase === 'paused') drawPaused(ctx);
}
