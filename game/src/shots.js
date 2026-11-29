// Ember Clash — deterministic screenshot mode.
// One clear job: drive the game through a fixed, seeded script so each
// ?shot= URL renders the same scene every time it loads.
//   ?shot=start — character-select screen, both fighters pre-picked.
//   ?shot=play  — mid-fight, both fighters trading blows, hit sparks in the air.
//   ?shot=end   — the KO banner up, the winner standing over the loser.
// shots.json at the repo root lists these queries.

import { mulberry32 } from './config.js';

// A scripted bout: a list of per-frame inputs for each player. The same seed
// always builds the same bout.
export function buildPlayScript(seed) {
  const rnd = mulberry32(seed);
  const frames = [];
  // 0-59: walk toward each other. 60+: trade attacks in a seeded rhythm.
  for (let frame = 0; frame < 420; frame++) {
    const p1 = { toward: false, away: false, jump: false, block: false, light: false, heavy: false, special: false, dashTap: 0 };
    const p2 = { ...p1 };
    if (frame < 55) {
      p1.toward = true;
      p2.toward = true;
    } else {
      const roll = rnd();
      if (roll < 0.16) p1.light = true;
      else if (roll < 0.24) p1.heavy = true;
      else if (roll < 0.30) p1.special = true;
      else if (roll < 0.38) p1.block = true;
      else if (roll < 0.46) p1.toward = true;
      else if (roll < 0.50) p1.jump = true;
      const roll2 = rnd();
      if (roll2 < 0.16) p2.light = true;
      else if (roll2 < 0.24) p2.heavy = true;
      else if (roll2 < 0.30) p2.special = true;
      else if (roll2 < 0.38) p2.block = true;
      else if (roll2 < 0.46) p2.toward = true;
      else if (roll2 < 0.50) p2.jump = true;
    }
    frames.push([p1, p2]);
  }
  return frames;
}

// The KO scenario: P2 starts at 6 HP and P1 finishes the round with a heavy.
export function buildEndScript(seed) {
  const rnd = mulberry32(seed);
  const frames = [];
  for (let frame = 0; frame < 420; frame++) {
    const p1 = { toward: false, away: false, jump: false, block: false, light: false, heavy: false, special: false, dashTap: 0 };
    const p2 = { ...p1 };
    if (frame < 55) { p1.toward = true; p2.toward = true; }
    else if (frame === 60) p1.heavy = true;
    else if (frame === 110) p1.light = true;
    else if (frame === 150) p1.heavy = true;
    else if (frame === 200) p1.light = true;
    else if (frame === 240) p1.heavy = true;
    else if (frame === 300) p1.heavy = true;
    else if (frame % 47 === 0) p2.block = true;
    else if (rnd() < 0.1) p2.away = true;
    frames.push([p1, p2]);
  }
  return frames;
}

export const SHOT_CONFIG = {
  start: { phase: 'select', freezeAt: 30, seed: 20261129 },
  play: { phase: 'fight', freezeAt: 300, seed: 20261129, script: buildPlayScript },
  // end: freeze once the KO banner is up (roundEndT 40), not at a script frame,
  // so the round never rolls over into round 2 before the capture.
  end: { phase: 'fight', freezeAt: 330, seed: 20261129, script: buildEndScript, p2hp: 6, freezeOnRoundEnd: true },
};
