// Ember Clash — fighter state.
// One clear job: build a fighter and step its state machine one frame:
// walking, jumping, crouching, blocking, dashing, attacking, being hit.

import { GROUND_Y, STAGE_LEFT, STAGE_RIGHT, GRAVITY, MOVES, FIGHTERS, clamp } from './config.js';

export function makeFighter(fighterId, x, facing) {
  const def = FIGHTERS[fighterId];
  return {
    def,
    x, y: GROUND_Y,
    vx: 0, vy: 0,
    facing,                 // 1 = faces right, -1 = faces left
    state: 'idle',          // idle|walk|jump|air|dash|attack|hit|blockstun|ko|win
    stateT: 0,              // frames spent in this state
    crouching: false,
    blocking: false,
    onGround: true,
    hp: 100,
    meter: 0,
    roundsWon: 0,
    attack: null,           // { move, name, phase, t, hasHit, def }
    hitstun: 0,
    blockstun: 0,
    dashT: 0,
    dashDir: 0,
    walkPhase: 0,           // animation clock for the walk cycle
    idlePhase: Math.random() * 6.28,
    airborne: false,
  };
}

export function bodyWidth(f) {
  return 46 * f.def.bulk;
}

export function bodyHeight(f) {
  return f.crouching ? 96 : 138;
}

// Resolve a move's numbers for this fighter (reach/damage/timing scaled).
export function moveStats(f, moveName) {
  const base = MOVES[moveName];
  const s = f.def.speed;
  return {
    startup: Math.max(2, Math.round(base.startup / s)),
    active: base.active,
    recovery: Math.max(3, Math.round(base.recovery / s)),
    damage: Math.max(1, Math.round(base.damage * f.def.damage)),
    reach: Math.round(base.reach * f.def.reach),
    height: base.height,
    hitstop: base.hitstop,
    knockback: base.knockback,
    meter: base.meter,
    launch: base.launch,
  };
}

export function startAttack(f, moveName) {
  const stats = moveStats(f, moveName);
  // Specials spend meter: 25 for a projectile, the full 100 for a super.
  if (moveName === 'special') f.meter = Math.max(0, f.meter - 25);
  if (moveName === 'super') f.meter = 0;
  f.attack = { move: moveName, stats, phase: 'startup', t: 0, hasHit: false };
  f.state = 'attack';
  f.stateT = 0;
  f.vx = 0;
  return f.attack;
}

export function setState(f, state) {
  f.state = state;
  f.stateT = 0;
}

function land(f) {
  f.y = GROUND_Y;
  f.vy = 0;
  f.onGround = true;
  f.airborne = false;
  if (f.state === 'jump' || f.state === 'air') setState(f, 'idle');
}

// Step one fighter for one frame. `input` is readPlayer()/scripted output.
// Returns events the combat layer reacts to: { jumped, dashed, landed }.
export function stepFighter(f, input, opponent) {
  const events = { jumped: false, dashed: false, landed: false };
  f.stateT++;
  f.idlePhase += 0.05;

  // Hitstun / blockstun count down and freeze the fighter.
  if (f.hitstun > 0) {
    f.hitstun--;
    if (f.hitstun === 0 && f.state === 'hit') setState(f, 'idle');
  }
  if (f.blockstun > 0) {
    f.blockstun--;
    if (f.blockstun === 0 && f.state === 'blockstun') setState(f, 'idle');
  }
  const stunned = f.hitstun > 0 || f.blockstun > 0;

  // Attack timeline: startup -> active -> recovery -> idle.
  if (f.attack) {
    const a = f.attack;
    a.t++;
    const total = a.stats.startup + a.stats.active + a.stats.recovery;
    if (a.t <= a.stats.startup) a.phase = 'startup';
    else if (a.t <= a.stats.startup + a.stats.active) a.phase = 'active';
    else a.phase = 'recovery';
    if (a.t >= total) {
      f.attack = null;
      if (f.state === 'attack') setState(f, 'idle');
    }
  }

  if (f.state === 'ko' || f.state === 'win') {
    // No control while down or celebrating.
  } else if (stunned) {
    // No control while stunned.
  } else if (f.attack) {
    // No movement while an attack is out.
  } else if (f.state === 'dash') {
    f.x += f.dashDir * 11;
    f.dashT--;
    if (f.dashT <= 0) setState(f, 'idle');
  } else {
    // Grounded / airborne control.
    f.blocking = false;
    f.crouching = false;
    if (input.block && f.onGround) {
      f.blocking = true;
      f.crouching = true;
      if (f.state !== 'crouch') setState(f, 'crouch');
    } else if (input.toward || input.away) {
      const speed = f.def.walkSpeed * (input.away ? 0.8 : 1);
      f.x += (input.toward ? 1 : -1) * speed * f.facing;
      f.walkPhase += 0.22;
      if (f.onGround && f.state !== 'walk') setState(f, 'walk');
    } else if (f.onGround && f.state !== 'idle') {
      setState(f, 'idle');
    }

    if (input.jump && f.onGround) {
      f.vy = -f.def.jumpPower;
      f.onGround = false;
      f.airborne = true;
      setState(f, 'jump');
      events.jumped = true;
    }

    if (input.dashTap !== 0 && f.onGround) {
      f.dashDir = input.dashTap * f.facing;
      f.dashT = 9;
      setState(f, 'dash');
      events.dashed = true;
    }

    if (input.light) startAttack(f, 'light');
    else if (input.heavy) startAttack(f, 'heavy');
    else if (input.special) {
      // A full meter fires the super instead of the plain special.
      if (f.meter >= 100) startAttack(f, 'super');
      else if (f.meter >= 25) startAttack(f, 'special');
    }
  }

  // Physics: gravity, floor, stage walls.
  if (!f.onGround) {
    f.vy += GRAVITY;
    f.y += f.vy;
    if (f.y >= GROUND_Y) {
      land(f);
      events.landed = true;
    }
  }
  f.x = clamp(f.x, STAGE_LEFT + 30, STAGE_RIGHT - 30);

  // Face the opponent while standing.
  if (opponent && f.state !== 'ko' && f.state !== 'attack') {
    f.facing = opponent.x >= f.x ? 1 : -1;
  }
  return events;
}

// Push two overlapping fighters apart so they cannot stand inside each other.
export function separate(a, b) {
  const minGap = (bodyWidth(a) + bodyWidth(b)) / 2 + 6;
  const gap = b.x - a.x;
  if (Math.abs(gap) < minGap && a.state !== 'ko' && b.state !== 'ko') {
    const push = (minGap - Math.abs(gap)) / 2;
    const dir = gap >= 0 ? 1 : -1;
    a.x = clamp(a.x - push * dir, STAGE_LEFT + 30, STAGE_RIGHT - 30);
    b.x = clamp(b.x + push * dir, STAGE_LEFT + 30, STAGE_RIGHT - 30);
  }
}
