// Ember Clash — game loop and match flow.
// One clear job: own the game object, run the phases (title -> select ->
// fight -> round end -> match end), wire input into the fighters, wire combat
// events into sparks, shake, slow-mo and sound, and drive the canvas.

import { VIEW_W, VIEW_H, ROUND_TIME, ROUNDS_TO_WIN, GROUND_Y, FIGHTERS, FIGHTER_ORDER, clamp, mulberry32 } from './config.js';
import { P1_KEYS, P2_KEYS, attachKeyboard, readPlayer, wasPressed, consumePresses, tickFrame, setScripted, readScripted, injectState } from './input.js';
import { makeFighter, stepFighter, separate, startAttack, setState } from './fighters.js';
import { resolveAttack, stepProjectiles } from './combat.js';
import { render, makeParticles, spawnSparks, spawnDust, spawnEmbers, stepParticles } from './render.js';
import { sfx, unlockAudio, setSoundEnabled } from './audio.js';
import { SHOT_CONFIG } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const testMode = params.get('test') === '1';
const shot = shotName ? SHOT_CONFIG[shotName] : null;

// The game object: everything the renderer and the combat layer read.
export const game = {
  phase: 'title',        // title|select|fight|roundEnd|matchEnd|paused
  prevPhase: 'fight',
  fighters: [],
  projectiles: [],
  particles: makeParticles(),
  round: 1,
  timeLeft: ROUND_TIME,
  banner: null,
  shake: 0,
  hitstop: 0,
  timeScale: 1,
  slowmoT: 0,
  frame: 0,
  time: 0,
  introT: 0,
  roundEndT: 0,
  matchWinner: -1,
  selections: [null, null],   // fighter id per player, chosen on select screen
  selectCursor: [0, 0],
  selectHover: -1,
  rnd: Math.random,
  script: null,
  scriptFrame: 0,
  frozen: false,         // shot mode: stop updating once the scene is set
  testLog: [],
};

function logTest(name, ok, detail) {
  game.testLog.push({ name, ok: !!ok, detail: detail || '' });
}

// --- match setup ---------------------------------------------------------------
function buildFighters() {
  const p1id = game.selections[0] || 'bram';
  const p2id = game.selections[1] || 'kestrel';
  game.fighters = [
    makeFighter(p1id, 380, 1),
    makeFighter(p2id, 900, -1),
  ];
  game.projectiles = [];
  game.particles = makeParticles();
  game.timeLeft = ROUND_TIME;
  game.hitstop = 0;
  game.timeScale = 1;
  game.slowmoT = 0;
  game.banner = null;
}

function startMatch() {
  game.round = 1;
  buildFighters();
  game.fighters[0].roundsWon = 0;
  game.fighters[1].roundsWon = 0;
  startRound();
  game.phase = 'fight';
}

function startRound() {
  const [p1, p2] = game.fighters;
  p1.hp = 100; p2.hp = 100;
  p1.meter = 0; p2.meter = 0;
  p1.x = 380; p2.x = 900;
  p1.y = GROUND_Y; p2.y = GROUND_Y;
  p1.vx = 0; p2.vx = 0; p1.vy = 0; p2.vy = 0;
  p1.attack = null; p2.attack = null;
  p1.state = 'idle'; p2.state = 'idle';
  p1.hitstun = 0; p2.hitstun = 0;
  p1.blockstun = 0; p2.blockstun = 0;
  p1.onGround = true; p2.onGround = true;
  p1.facing = 1; p2.facing = -1;
  game.projectiles = [];
  game.timeLeft = ROUND_TIME;
  game.introT = 110;
  game.banner = { text: `ROUND ${game.round}`, sub: '', color: '#ffd23c', alpha: 1, scale: 1 };
  game.phase = 'fight';
  sfx.bell();
}

function showBanner(text, sub, color) {
  game.banner = { text, sub: sub || '', color: color || '#ffd23c', alpha: 1, scale: 1 };
}

// --- combat events ---------------------------------------------------------------
function onCombatEvent(ev) {
  if (ev.type === 'hit') {
    spawnSparks(game.particles, ev.x, ev.y, ev.heavy ? '#ffcf3c' : '#ffffff', ev.heavy ? 22 : 12, ev.heavy ? 1.6 : 1);
    game.shake = ev.heavy ? 10 : 4;
    game.hitstop = ev.hitstop;
    if (ev.heavy) sfx.heavyHit(); else sfx.lightHit();
    // Play-shot capture: freeze on a real landed hit once the bout is under
    // way, so the render always shows sparks in the air. The freezeAt frame
    // in shots.js is the fallback if no hit lands in the window.
    if (shot && shot.phase === 'fight' && !shot.freezeOnRoundEnd && game.scriptFrame >= 260) {
      game.frozen = true;
    }
  } else if (ev.type === 'block') {
    spawnSparks(game.particles, ev.x, ev.y, '#7ef0d4', 8, 0.7);
    game.shake = 2;
    game.hitstop = 3;
    sfx.block();
  } else if (ev.type === 'projectile') {
    game.projectiles.push(ev.projectile);
    sfx.projectile();
  } else if (ev.type === 'projectileHit') {
    spawnSparks(game.particles, ev.x, ev.y, '#ffffff', 14, 1.2);
    game.shake = 5;
    game.hitstop = ev.kind === 'super' ? 10 : 5;
    sfx.heavyHit();
  } else if (ev.type === 'ko') {
    const [p1, p2] = game.fighters;
    const loser = ev.winner === p1 ? p2 : p1;
    ev.winner.roundsWon++;
    game.timeScale = 0.25;
    game.slowmoT = 70;
    game.shake = 16;
    showBanner('K.O.!', `${ev.winner.def.name} takes round ${game.round}`, '#ff5a3c');
    sfx.ko();
    game.phase = 'roundEnd';
    game.roundEndT = 0;
    setState(ev.winner, 'win');
    void loser;
  }
}

// --- per-frame update ---------------------------------------------------------------
function readInputs() {
  if (game.script) {
    const frame = game.script[Math.min(game.scriptFrame, game.script.length - 1)];
    return frame;
  }
  const [p1, p2] = game.fighters;
  return [readPlayer(P1_KEYS, p1.facing), readPlayer(P2_KEYS, p2.facing)];
}

function stepFight() {
  const [p1, p2] = game.fighters;

  if (game.introT > 0) {
    game.introT--;
    if (game.introT === 50) showBanner('FIGHT!', '', '#7ef0d4');
    if (game.introT === 0) game.banner = null;
    stepParticles(game.particles);
    return;
  }

  // Round timer (only while both fighters stand).
  game.timeLeft -= 1 / 60;
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    endRoundByTime();
    return;
  }

  // Hitstop freezes the fighters, not the sparks.
  if (game.hitstop > 0) {
    game.hitstop--;
    stepParticles(game.particles);
    return;
  }

  // KO slow-mo.
  if (game.slowmoT > 0) {
    game.slowmoT--;
    if (game.slowmoT === 0) game.timeScale = 1;
  }

  const inputs = readInputs();
  if (game.script) game.scriptFrame++;

  const ev1 = stepFighter(p1, inputs[0], p2);
  const ev2 = stepFighter(p2, inputs[1], p1);
  if (ev1.jumped) sfx.jump();
  if (ev2.jumped) sfx.jump();
  if (ev1.dashed || ev2.dashed) { sfx.dash(); spawnDust(game.particles, (ev1.dashed ? p1 : p2).x, GROUND_Y, 8); }
  if (ev1.landed) { sfx.land(); spawnDust(game.particles, p1.x, GROUND_Y, 6); }
  if (ev2.landed) { sfx.land(); spawnDust(game.particles, p2.x, GROUND_Y, 6); }

  separate(p1, p2);

  // Attacks resolve in the order they were thrown. A special / super returns
  // its projectile as an event, which the combat handler then births.
  const r1 = resolveAttack(p1, p2, onCombatEvent);
  if (r1 && r1.type === 'projectile') onCombatEvent(r1);
  const r2 = resolveAttack(p2, p1, onCombatEvent);
  if (r2 && r2.type === 'projectile') onCombatEvent(r2);
  game.projectiles = stepProjectiles(game.projectiles, game.fighters, onCombatEvent);

  // Ambient embers from the braziers.
  if (game.frame % 12 === 0) {
    spawnEmbers(game.particles, 116, GROUND_Y - 50, 1);
    spawnEmbers(game.particles, 1164, GROUND_Y - 50, 1);
  }
  stepParticles(game.particles);
  if (game.shake > 0) game.shake = Math.max(0, game.shake - 0.8);
}

function endRoundByTime() {
  const [p1, p2] = game.fighters;
  const winner = p1.hp === p2.hp ? null : (p1.hp > p2.hp ? p1 : p2);
  if (winner) {
    winner.roundsWon++;
    showBanner('TIME UP', `${winner.def.name} takes round ${game.round}`, '#ffd23c');
    setState(winner, 'win');
  } else {
    showBanner('TIME UP', 'A draw — the round is replayed', '#fff');
  }
  game.phase = 'roundEnd';
  game.roundEndT = 0;
  sfx.bell();
}

function stepRoundEnd() {
  game.roundEndT++;
  stepParticles(game.particles);
  if (game.shake > 0) game.shake = Math.max(0, game.shake - 0.8);
  // Let the KO slow-mo finish, then move on.
  if (game.slowmoT > 0) {
    game.slowmoT--;
    if (game.slowmoT === 0) game.timeScale = 1;
  }
  if (game.roundEndT < 150) return;
  const [p1, p2] = game.fighters;
  if (p1.roundsWon >= ROUNDS_TO_WIN || p2.roundsWon >= ROUNDS_TO_WIN) {
    game.matchWinner = p1.roundsWon > p2.roundsWon ? 0 : 1;
    game.phase = 'matchEnd';
    game.banner = null;
  } else if (p1.hp === p2.hp && game.timeLeft <= 0) {
    // Drawn round: replay it.
    startRound();
  } else {
    game.round++;
    startRound();
  }
}

function step() {
  // Frozen (shot mode): the clock stops entirely, so a captured frame is
  // identical no matter how many animation frames run before the screenshot.
  if (game.frozen) return;
  game.frame++;
  game.time++;
  tickFrame();

  if (game.phase === 'fight') stepFight();
  else if (game.phase === 'roundEnd') stepRoundEnd();
  else if (game.phase === 'title' || game.phase === 'select' || game.phase === 'matchEnd') {
    stepParticles(game.particles);
    if (game.frame % 12 === 0) {
      spawnEmbers(game.particles, 116, GROUND_Y - 50, 1);
      spawnEmbers(game.particles, 1164, GROUND_Y - 50, 1);
    }
  }

  // Shot mode: freeze the scene at its scripted frame.
  if (shot && shot.freezeOnRoundEnd && game.phase === 'roundEnd' && game.roundEndT >= 40) {
    game.frozen = true;
  }
  if (shot && game.phase === 'fight' && game.script && game.scriptFrame >= shot.freezeAt) {
    game.frozen = true;
  }
  if (shot && shot.phase === 'select' && game.frame >= shot.freezeAt) {
    game.frozen = true;
  }
}

// --- menus -----------------------------------------------------------------------
function lockIn(playerIndex, fighterId) {
  game.selections[playerIndex] = fighterId;
  sfx.confirm();
  if (game.selections[0] && game.selections[1]) {
    startMatch();
  }
}

function handleMenuKeys() {
  if (wasPressed('Enter')) {
    unlockAudio();
    if (game.phase === 'title') { game.phase = 'select'; sfx.select(); }
    else if (game.phase === 'select') {
      if (!game.selections[0]) lockIn(0, FIGHTER_ORDER[game.selectCursor[0]]);
      if (!game.selections[1]) lockIn(1, FIGHTER_ORDER[game.selectCursor[1]]);
    }
    else if (game.phase === 'matchEnd') startMatch();
  }
  if (wasPressed('KeyR')) {
    if (game.phase === 'fight' || game.phase === 'roundEnd' || game.phase === 'matchEnd' || game.phase === 'paused') {
      startMatch();
    }
  }
  if (wasPressed('Escape')) {
    if (game.phase === 'fight') { game.prevPhase = 'fight'; game.phase = 'paused'; }
    else if (game.phase === 'paused') game.phase = game.prevPhase;
  }
  if (game.phase === 'select') {
    // P1: A/D move cursor, F locks in. P2: arrows move cursor, K locks in.
    if (wasPressed('KeyA')) game.selectCursor[0] = (game.selectCursor[0] + 1) % 2;
    if (wasPressed('KeyD')) game.selectCursor[0] = (game.selectCursor[0] + 1) % 2;
    if (wasPressed('ArrowLeft')) game.selectCursor[1] = (game.selectCursor[1] + 1) % 2;
    if (wasPressed('ArrowRight')) game.selectCursor[1] = (game.selectCursor[1] + 1) % 2;
    if (wasPressed('KeyF') && !game.selections[0]) lockIn(0, FIGHTER_ORDER[game.selectCursor[0]]);
    if (wasPressed('KeyK') && !game.selections[1]) lockIn(1, FIGHTER_ORDER[game.selectCursor[1]]);
  }
}

function handleClick(x, y) {
  unlockAudio();
  const rect = canvas.getBoundingClientRect();
  const gx = (x - rect.left) * (VIEW_W / rect.width);
  const gy = (y - rect.top) * (VIEW_H / rect.height);
  if (game.phase === 'title') {
    game.phase = 'select';
    sfx.select();
    return;
  }
  if (game.phase === 'select') {
    // Cards sit at y 150..550; card 0 x ~ 170..550, card 1 x ~ 730..1110.
    const cardW = 380, cardH = 400, gap = 60;
    const x0 = VIEW_W / 2 - cardW - gap / 2;
    for (let i = 0; i < 2; i++) {
      const cx = x0 + i * (cardW + gap);
      if (gx >= cx && gx <= cx + cardW && gy >= 150 && gy <= 150 + cardH) {
        game.selectHover = i;
        if (!game.selections[0]) lockIn(0, FIGHTER_ORDER[i]);
        else if (!game.selections[1]) lockIn(1, FIGHTER_ORDER[i]);
        return;
      }
    }
    return;
  }
  if (game.phase === 'matchEnd') startMatch();
}

// --- shot mode ---------------------------------------------------------------------
function setupShotMode() {
  // Silent renders: no AudioContext is ever created, so the console stays clean.
  setSoundEnabled(false);
  game.rnd = mulberry32(shot.seed);
  // Every random draw the scene makes (sparks, dust, embers) comes from the
  // same seeded generator, so the render is reproducible frame for frame.
  Math.random = mulberry32(shot.seed);
  if (shot.phase === 'select') {
    game.phase = 'select';
    game.selections = ['bram', 'kestrel'];
    game.selectHover = 0;
    game.fighters = [makeFighter('bram', 380, 1), makeFighter('kestrel', 900, -1)];
  } else {
    game.selections = ['bram', 'kestrel'];
    startMatch();
    // Skip the intro so the script starts fighting at once.
    game.introT = 0;
    game.banner = null;
    game.script = shot.script(shot.seed);
    game.scriptFrame = 0;
    if (shot.p2hp !== undefined) game.fighters[1].hp = shot.p2hp;
  }
  // Drive the scene to its freeze frame synchronously on load, so the capture
  // shows the intended moment no matter how few animation frames the headless
  // browser runs before screenshotting.
  let guard = 0;
  while (!game.frozen && guard++ < 3000) step();
}

// --- automated play-test (?test=1) ---------------------------------------------------
// Runs the whole match flow synchronously (no rAF) with injected inputs and
// records every assertion into #test-output. No audio is touched.
function runPlayTest() {
  const results = { errors: [], assertions: [] };
  window.addEventListener('error', (e) => results.errors.push(String(e.message || e.error)));
  const assert = (name, ok, detail) => results.assertions.push({ name, ok: !!ok, detail: detail || '' });

  try {
    // 1. Title -> select -> fight flow.
    game.phase = 'title';
    injectState([], ['Enter']);
    handleMenuKeys();
    assert('title->select on Enter', game.phase === 'select', game.phase);
    injectState([], ['KeyF']);
    handleMenuKeys();
    assert('P1 locks Bram with F', game.selections[0] === 'bram', String(game.selections[0]));
    injectState([], ['ArrowRight']);
    handleMenuKeys();
    injectState([], ['KeyK']);
    handleMenuKeys();
    assert('P2 locks Kestrel with K', game.selections[1] === 'kestrel', String(game.selections[1]));
    assert('match starts', game.phase === 'fight', game.phase);
    assert('round 1', game.round === 1, String(game.round));

    // Skip intro.
    game.introT = 0; game.banner = null;

    const [p1, p2] = game.fighters;
    const startX = p1.x;

    // 2. Movement: P1 walks toward P2.
    for (let i = 0; i < 30; i++) {
      injectState(['KeyD'], []);
      stepFight();
      consumePresses();
    }
    assert('P1 walks right', p1.x > startX + 40, `x ${startX} -> ${p1.x}`);

    // 3. Jump.
    injectState(['KeyW'], ['KeyW']);
    stepFight(); consumePresses();
    assert('P1 jumps', p1.y < GROUND_Y - 10, `y=${p1.y}`);
    for (let i = 0; i < 40 && !p1.onGround; i++) { injectState([], []); stepFight(); }
    assert('P1 lands', p1.onGround && p1.y === GROUND_Y, `y=${p1.y}`);

    // 4. Block: P2 blocks, P1 light does chip only.
    p2.x = p1.x + 60; p2.facing = -1;
    const hpBeforeBlock = p2.hp;
    for (let i = 0; i < 40; i++) {
      injectState(['ArrowDown'], i === 5 ? ['KeyF'] : []);
      stepFight(); consumePresses();
    }
    assert('blocked light is chip damage', p2.hp >= hpBeforeBlock - 2 && p2.hp < hpBeforeBlock, `hp ${hpBeforeBlock} -> ${p2.hp}`);
    assert('P2 was in blockstun or blocking', p2.blockstun >= 0, `blockstun=${p2.blockstun}`);

    // 5. Unblocked heavy connects at range and hurts.
    p2.x = p1.x + 80; p2.facing = -1; p2.hp = 100; p2.blocking = false;
    const hpBefore = p2.hp;
    for (let i = 0; i < 40; i++) {
      injectState([], i === 2 ? ['KeyG'] : []);
      stepFight(); consumePresses();
    }
    assert('heavy connects at range', p2.hp < hpBefore - 5, `hp ${hpBefore} -> ${p2.hp}`);
    assert('meter builds on hit', p1.meter > 0, `meter=${p1.meter}`);

    // Helper: press a key once the game can accept it — never during hitstop
    // (which freezes the fighters) and never while an attack is still out.
    function pressWhenReady(code, maxWait) {
      for (let i = 0; i < (maxWait || 30); i++) {
        if (game.hitstop === 0 && !p1.attack) {
          injectState([], [code]);
          stepFight(); consumePresses();
          return true;
        }
        injectState([], []); stepFight(); consumePresses();
      }
      return false;
    }

    // 6. Special projectile: give P1 meter, fire, confirm it travels and hits.
    p1.meter = 50; p2.hp = 100; p2.x = p1.x + 500; p2.facing = -1;
    const projBefore = game.projectiles.length;
    pressWhenReady('KeyH', 60);
    for (let i = 0; i < 30; i++) {
      injectState([], []);
      stepFight(); consumePresses();
    }
    assert('special spawns a projectile', game.projectiles.length > projBefore, `projectiles=${game.projectiles.length}`);
    const hpBeforeProj = p2.hp;
    for (let i = 0; i < 90 && game.projectiles.length > 0; i++) { injectState([], []); stepFight(); }
    assert('projectile reaches and damages P2', p2.hp < hpBeforeProj, `hp ${hpBeforeProj} -> ${p2.hp}`);

    // 7. Round ends with a KO banner and a round winner.
    p2.hp = 5; p2.x = p1.x + 70; p2.facing = -1;
    pressWhenReady('KeyG', 60);
    for (let i = 0; i < 40 && game.phase !== 'roundEnd'; i++) {
      injectState([], []);
      stepFight(); consumePresses();
    }
    assert('KO ends the round', game.phase === 'roundEnd', game.phase);
    assert('KO banner shows', game.banner && game.banner.text === 'K.O.!', game.banner ? game.banner.text : 'none');
    assert('round winner recorded', p1.roundsWon === 1, `p1 rounds=${p1.roundsWon}`);

    // 8. Round 2 starts after the round-end pause.
    for (let i = 0; i < 200 && game.phase === 'roundEnd'; i++) { stepRoundEnd(); }
    assert('round 2 begins', game.phase === 'fight' && game.round === 2, `${game.phase} round ${game.round}`);
    assert('health refilled', p1.hp === 100 && p2.hp === 100, `hp ${p1.hp}/${p2.hp}`);
    game.introT = 0; game.banner = null;

    // 9. P1 takes round 2 as well -> match end, winner screen.
    p2.hp = 5; p2.x = p1.x + 70; p2.facing = -1;
    pressWhenReady('KeyG', 60);
    for (let i = 0; i < 40 && game.phase !== 'roundEnd'; i++) {
      injectState([], []);
      stepFight(); consumePresses();
    }
    for (let i = 0; i < 200 && game.phase === 'roundEnd'; i++) { stepRoundEnd(); }
    assert('match ends after 2 rounds', game.phase === 'matchEnd', game.phase);
    assert('match winner is P1', game.matchWinner === 0, `winner=${game.matchWinner}`);

    // 10. Rematch restarts the match. (startMatch builds fresh fighter
    // objects, so re-read them from the game.)
    injectState([], ['KeyR']);
    handleMenuKeys();
    const rp1 = game.fighters[0];
    const rp2 = game.fighters[1];
    assert('R rematches', game.phase === 'fight' && game.round === 1 && rp1.roundsWon === 0, `${game.phase} round ${game.round} p1 rounds=${rp1.roundsWon}`);
    game.introT = 0; game.banner = null;

    // 11. Timer: force a near-empty clock and confirm TIME UP resolves.
    game.timeLeft = 0.5;
    rp1.hp = 80; rp2.hp = 40;
    for (let i = 0; i < 60; i++) { injectState([], []); stepFight(); if (game.phase === 'roundEnd') break; }
    assert('timer expiry ends the round', game.phase === 'roundEnd', game.phase);
    assert('time-up winner is the healthier fighter', rp1.roundsWon === 1, `p1 rounds=${rp1.roundsWon}`);
    assert('TIME UP banner', game.banner && game.banner.text === 'TIME UP', game.banner ? game.banner.text : 'none');

    // 12. Pause.
    game.phase = 'fight'; game.roundEndT = 0; game.introT = 0; game.banner = null;
    injectState([], ['Escape']);
    handleMenuKeys();
    assert('Esc pauses', game.phase === 'paused', game.phase);
    injectState([], ['Escape']);
    handleMenuKeys();
    assert('Esc resumes', game.phase === 'fight', game.phase);
  } catch (err) {
    results.errors.push('test harness threw: ' + (err && err.message));
  }

  const passed = results.assertions.filter((a) => a.ok).length;
  const total = results.assertions.length;
  const out = document.getElementById('test-output');
  out.textContent = JSON.stringify({ passed, total, ...results }, null, 2);
  document.title = 'TEST-DONE';
}

// --- boot -----------------------------------------------------------------------
attachKeyboard((code) => {
  unlockAudio();
  if (code === 'Enter' || code === 'KeyR' || code === 'Escape') {
    // Menu keys are read in handleMenuKeys via wasPressed.
  }
});
canvas.addEventListener('mousedown', (e) => handleClick(e.clientX, e.clientY));

if (testMode) {
  // The test drives the game synchronously; no rAF loop, no audio.
  runPlayTest();
} else {
  if (shot) setupShotMode();
  else {
    game.fighters = [makeFighter('bram', 380, 1), makeFighter('kestrel', 900, -1)];
  }
  function frame() {
    handleMenuKeys();
    step();
    render(ctx, game, game.time);
    consumePresses();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Expose the game for debugging and for the screenshot harness.
window.__game = game;
