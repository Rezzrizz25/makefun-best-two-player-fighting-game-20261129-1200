// Ember Clash — combat resolution.
// One clear job: decide when an attack or a projectile connects, apply damage,
// chip, meter, knockback, launches, hitstop and KO. Pure logic, no drawing.

import { STAGE_LEFT, STAGE_RIGHT, GROUND_Y, clamp } from './config.js';
import { bodyWidth, bodyHeight, setState } from './fighters.js';

export function makeProjectile(owner, x, y, dir, kind) {
  const def = owner.def;
  const isSuper = kind === 'super';
  return {
    owner,
    x, y,
    vx: dir * def.projectileSpeed * (isSuper ? 1.25 : 1),
    kind,
    damage: isSuper ? 22 : 8,
    radius: isSuper ? 26 : 14,
    color: def.projectileColor,
    life: 240,
    hit: false,
  };
}

// The striking limb's box while a move is in its active frames, or null.
export function attackBox(f) {
  const a = f.attack;
  if (!a || a.phase !== 'active') return null;
  const reach = a.stats.reach;
  const w = reach;
  const h = a.stats.height;
  const x0 = f.facing === 1 ? f.x + bodyWidth(f) / 2 : f.x - bodyWidth(f) / 2 - w;
  return { x: x0, y: f.y - h - 18, w, h };
}

export function hurtBox(f) {
  const w = bodyWidth(f);
  const h = bodyHeight(f);
  return { x: f.x - w / 2, y: f.y - h, w, h };
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// Resolve one attack's active frames against its target. Returns an event
// object when a hit lands or a projectile is born, or null.
export function resolveAttack(attacker, defender, onEvent) {
  const a = attacker.attack;
  if (!a || a.phase !== 'active' || a.hasHit) return null;

  // A special / super is a projectile, not a melee swing: it births the
  // projectile on its first active frame regardless of range, and deals no
  // contact damage of its own.
  if ((a.move === 'special' || a.move === 'super') && !a.spawned) {
    a.hasHit = true;
    a.spawned = true;
    const kind = a.move === 'super' ? 'super' : 'special';
    return {
      type: 'projectile',
      projectile: makeProjectile(
        attacker,
        attacker.x + attacker.facing * (bodyWidth(attacker) / 2 + 20),
        attacker.y - 95,
        attacker.facing,
        kind,
      ),
    };
  }
  if (a.move === 'special' || a.move === 'super') return null;

  const box = attackBox(attacker);
  if (!box) return null;
  if (!boxesOverlap(box, hurtBox(defender))) return null;

  a.hasHit = true;
  const stats = a.stats;
  const blocked = defender.blocking && defender.onGround && defender.state !== 'ko';
  const damage = blocked ? Math.max(1, Math.floor(stats.damage * 0.15)) : stats.damage;

  applyHit(defender, attacker, {
    damage,
    blocked,
    knockback: blocked ? stats.knockback * 0.4 : stats.knockback,
    launch: blocked ? 0 : stats.launch,
    hitstop: stats.hitstop,
    meterGain: stats.meter,
  }, onEvent);

  return { type: 'hit', blocked, damage };
}

// Step all projectiles: move them, test them against their target, expire them.
export function stepProjectiles(projectiles, fighters, onEvent) {
  const kept = [];
  for (const p of projectiles) {
    p.x += p.vx;
    p.life--;
    const target = fighters.find((f) => f !== p.owner);
    let consumed = false;
    if (target && target.state !== 'ko') {
      const dx = p.x - target.x;
      const dy = p.y - (target.y - bodyHeight(target) / 2);
      if (Math.abs(dx) < bodyWidth(target) / 2 + p.radius && Math.abs(dy) < bodyHeight(target) / 2 + p.radius) {
        const blocked = target.blocking && target.onGround;
        const damage = blocked ? Math.max(1, Math.floor(p.damage * 0.15)) : p.damage;
        applyHit(target, p.owner, {
          damage,
          blocked,
          knockback: blocked ? 2 : 6,
          launch: 0,
          hitstop: p.kind === 'super' ? 10 : 5,
          meterGain: 0,
        }, onEvent);
        consumed = true;
        onEvent({ type: 'projectileHit', x: p.x, y: p.y, blocked, kind: p.kind });
      }
    }
    if (!consumed && p.life > 0 && p.x > STAGE_LEFT - 80 && p.x < STAGE_RIGHT + 80) {
      kept.push(p);
    }
  }
  return kept;
}

function applyHit(defender, attacker, opts, onEvent) {
  const { damage, blocked, knockback, launch, hitstop, meterGain } = opts;
  defender.hp = clamp(defender.hp - damage, 0, 100);
  defender.meter = clamp(defender.meter + 4, 0, 100);
  attacker.meter = clamp(attacker.meter + (meterGain > 0 ? meterGain : 6), 0, 100);

  if (blocked) {
    defender.blockstun = 10;
    setState(defender, 'blockstun');
  } else {
    defender.hitstun = 12 + Math.floor(damage / 2);
    setState(defender, 'hit');
    defender.attack = null;
    if (launch > 0) {
      defender.vy = -launch;
      defender.onGround = false;
      defender.airborne = true;
    }
  }
  defender.x = clamp(defender.x + attacker.facing * knockback * 2, STAGE_LEFT + 30, STAGE_RIGHT - 30);

  onEvent({
    type: blocked ? 'block' : 'hit',
    x: defender.x - attacker.facing * (bodyWidth(defender) / 2 + 6),
    y: defender.y - 100,
    damage,
    hitstop,
    heavy: damage >= 9,
    defender,
  });

  if (defender.hp <= 0) {
    defender.hp = 0;
    defender.attack = null;
    setState(defender, 'ko');
    defender.vy = -6;
    defender.onGround = false;
    onEvent({ type: 'ko', x: defender.x, y: defender.y - 90, winner: attacker });
  }
}
