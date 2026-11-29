// Ember Clash — keyboard input.
// One clear job: turn raw key events into per-player held / just-pressed sets,
// and expose the same interface to scripted (deterministic) input drivers.

export const P1_KEYS = {
  left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS',
  light: 'KeyF', heavy: 'KeyG', special: 'KeyH',
};
export const P2_KEYS = {
  left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown',
  light: 'KeyK', heavy: 'KeyL', special: 'Semicolon',
};

const ALL_CODES = new Set([
  ...Object.values(P1_KEYS), ...Object.values(P2_KEYS),
  'Enter', 'KeyR', 'Escape', 'Space',
]);

// held: codes currently down. pressed: codes that went down since the last
// consumePresses() call (edge-triggered actions read from here).
const held = new Set();
let pressed = new Set();
let anyKeyCallback = null;

export function attachKeyboard(onAnyKey) {
  anyKeyCallback = onAnyKey || null;
  window.addEventListener('keydown', (event) => {
    if (!ALL_CODES.has(event.code)) return;
    if (event.code.startsWith('Arrow')) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
    if (anyKeyCallback) anyKeyCallback(event.code);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
    pressed.clear();
  });
}

export function isHeld(code) {
  return held.has(code);
}

export function wasPressed(code) {
  return pressed.has(code);
}

export function consumePresses() {
  pressed.clear();
}

// Read one player's current input as a plain object. `facing` flips left/right
// so "towards the opponent" is always the same logical direction.
export function readPlayer(map, facing) {
  const left = isHeld(map.left);
  const right = isHeld(map.right);
  return {
    toward: facing === 1 ? right : left,
    away: facing === 1 ? left : right,
    jump: wasPressed(map.jump),
    block: isHeld(map.block),
    crouch: isHeld(map.block),
    light: wasPressed(map.light),
    heavy: wasPressed(map.heavy),
    special: wasPressed(map.special),
    dashTap: dashTapFor(map, facing),
  };
}

// Double-tap a direction within 14 frames to dash. Tracked per mapping.
const tapMemory = new Map(); // code -> {frame, count}
let frameCounter = 0;

export function tickFrame() {
  frameCounter++;
}

function dashTapFor(map, facing) {
  const towardCode = facing === 1 ? map.right : map.left;
  const awayCode = facing === 1 ? map.left : map.right;
  if (wasPressed(towardCode)) {
    const mem = tapMemory.get(towardCode);
    if (mem && frameCounter - mem.frame <= 14) {
      tapMemory.set(towardCode, { frame: frameCounter, count: 0 });
      return 1;
    }
    tapMemory.set(towardCode, { frame: frameCounter, count: 1 });
  }
  if (wasPressed(awayCode)) {
    const mem = tapMemory.get(awayCode);
    if (mem && frameCounter - mem.frame <= 14) {
      tapMemory.set(awayCode, { frame: frameCounter, count: 0 });
      return -1;
    }
    tapMemory.set(awayCode, { frame: frameCounter, count: 1 });
  }
  return 0;
}

// --- Scripted input (deterministic shot mode + automated play-test) --------
// A scripted driver feeds the same held/pressed sets the keyboard does, so the
// game cannot tell a scripted bout from a human one.
const scripted = { p1: null, p2: null };

export function setScripted(playerIndex, input) {
  scripted[playerIndex === 0 ? 'p1' : 'p2'] = input;
}

export function clearScripted() {
  scripted.p1 = null;
  scripted.p2 = null;
}

export function readScripted(playerIndex) {
  return scripted[playerIndex === 0 ? 'p1' : 'p2'];
}

// Directly inject a held/pressed state (used by the play-test harness).
export function injectState(heldCodes, pressedCodes) {
  held.clear();
  pressed.clear();
  for (const code of heldCodes) held.add(code);
  for (const code of pressedCodes) pressed.add(code);
}
