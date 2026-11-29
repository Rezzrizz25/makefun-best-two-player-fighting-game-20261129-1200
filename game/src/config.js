// Ember Clash — shared constants and fighter definitions.
// One clear job: every number the combat and the renderer agree on lives here.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const GROUND_Y = 600;
export const STAGE_LEFT = 70;
export const STAGE_RIGHT = 1210;
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;
export const GRAVITY = 0.9;
export const WALK_PUSH = 0.6;

// A move's timing is counted in frames (60 fps). Reach is in pixels from the
// fighter's centre. Damage is in health points out of 100.
export const MOVES = {
  light:  { startup: 5,  active: 4,  recovery: 9,  damage: 5,  reach: 78,  height: 70, hitstop: 4, knockback: 3,  meter: 8,  launch: 0 },
  heavy:  { startup: 13, active: 5,  recovery: 19, damage: 11, reach: 104, height: 78, hitstop: 8, knockback: 9,  meter: 12, launch: 7 },
  special:{ startup: 10, active: 3,  recovery: 16, damage: 8,  reach: 60,  height: 60, hitstop: 5, knockback: 5,  meter: -25, launch: 0 },
  super:  { startup: 18, active: 4,  recovery: 26, damage: 22, reach: 70,  height: 90, hitstop: 12, knockback: 14, meter: -100, launch: 10 },
};

// Per-fighter overrides: a move's base numbers are scaled by these.
export const FIGHTERS = {
  bram: {
    id: 'bram',
    name: 'BRAM',
    title: 'the Ember Brawler',
    color: '#e8501e',
    dark: '#8f2a08',
    accent: '#ffb347',
    skin: '#f2c094',
    walkSpeed: 3.1,
    jumpPower: 15.5,
    bulk: 1.25,          // torso width / limb thickness multiplier
    reach: 1.12,         // reach multiplier: long slow haymakers
    damage: 1.15,
    speed: 0.9,          // attack timing multiplier (slower)
    projectileSpeed: 8.5,
    projectileColor: '#ff7a2a',
    superName: 'EMBER NOVA',
    blurb: 'Slow, heavy, unstoppable. Every hit hurts.',
  },
  kestrel: {
    id: 'kestrel',
    name: 'KESTREL',
    title: 'the Gale Striker',
    color: '#17a58d',
    dark: '#0a5c50',
    accent: '#7ef0d4',
    skin: '#e8b98a',
    walkSpeed: 4.5,
    jumpPower: 17,
    bulk: 0.9,
    reach: 0.95,         // shorter arms, but the lunge kick reaches far
    damage: 0.9,
    speed: 1.15,         // quick jabs, fast recovery
    projectileSpeed: 13,
    projectileColor: '#5cf2d6',
    superName: 'GALE TEMPEST',
    blurb: 'Fast feet, faster hands. Death by a hundred cuts.',
  },
};

export const FIGHTER_ORDER = ['bram', 'kestrel'];

// Deterministic pseudo-random generator (mulberry32) for screenshot mode.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}
