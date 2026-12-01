// VOIDPULSE — the loop: fixed-step simulation, screen state, and the
// ?shot= staging hook the screenshots are taken through. Live play reads
// the keyboard and mouse; a staged scene plays the autopilot instead and
// renders exactly one frame, so a screenshot is a frozen moment of a real
// game, not a mock-up.

import { BEST_KEY, STEP } from './config.js';
import { makeInput } from './input.js';
import { drawFrame, fitCanvas, SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { playEvents, setMuted, unlockAudio } from './sound.js';
import { makeWorld, resetWorld, stepAttract, stepWorld } from './world.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '7') || 7;

const world = makeWorld(seed);
let screen = SCREEN_TITLE;
let best = 0;
try {
  best = Number(window.localStorage.getItem(BEST_KEY) || '0') || 0;
} catch {
  best = 0;
}

let view = fitCanvas(canvas);
window.addEventListener('resize', () => { view = fitCanvas(canvas); });

function toField(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / Math.max(1, rect.width);
  const scaleY = canvas.height / Math.max(1, rect.height);
  const px = (clientX - rect.left) * scaleX;
  const py = (clientY - rect.top) * scaleY;
  return {
    x: (px - view.ox) / view.scale,
    y: (py - view.oy) / view.scale,
  };
}

const input = makeInput(canvas, toField);
let muted = false;

function saveBest() {
  try {
    window.localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // A blocked store costs nothing: the best score is a nicety.
  }
}

function announce() {
  if (!statusLine) return;
  if (screen === SCREEN_OVER) statusLine.textContent = `Game over. Final score ${world.score}. Best ${best}. Press R to play again.`;
  else if (screen === SCREEN_TITLE) statusLine.textContent = 'VOIDPULSE. Press any key to launch.';
  else statusLine.textContent = `Score ${world.score}, wave ${world.wave}, ${world.lives} ships left.`;
}

/** Start a fresh run from the title or game-over screen. */
function launch() {
  resetWorld(world, (Date.now() % 2147483647) || 7);
  screen = SCREEN_PLAY;
  announce();
}

function frame(now) {
  const dt = STEP;
  if (input.muteQueued) {
    input.muteQueued = false;
    muted = !muted;
    setMuted(muted);
  }
  if (input.pauseQueued) {
    input.pauseQueued = false;
    if (screen === SCREEN_PLAY) screen = SCREEN_PAUSE;
    else if (screen === SCREEN_PAUSE) screen = SCREEN_PLAY;
  }
  if (input.anyKeyQueued) {
    input.anyKeyQueued = false;
    unlockAudio();
    if (screen === SCREEN_TITLE) launch();
    else if (screen === SCREEN_OVER && input.restartQueued) launch();
  }
  if (input.restartQueued) {
    input.restartQueued = false;
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSE || screen === SCREEN_OVER) launch();
  }

  let events = null;
  if (screen === SCREEN_TITLE) stepAttract(world, dt);
  else if (screen === SCREEN_PLAY) {
    events = stepWorld(world, dt, input);
    if (events.gameOver) {
      screen = SCREEN_OVER;
      if (world.score > best) { best = world.score; saveBest(); }
      announce();
    } else if (events.waveClear || events.hits > 0 || events.kills > 0) {
      announce();
    }
    playEvents(events);
  }
  const ctx = canvas.getContext('2d');
  drawFrame(ctx, view, world, screen, best);
  requestAnimationFrame(frame);
}

if (shotName) {
  // Staged scene: play the autopilot forward, paint one frame, stop.
  // No loop, no audio, no storage writes — the shot is deterministic.
  const staged = stageShot(shotName, world, seed);
  screen = staged.screen;
  best = staged.best;
  const ctx = canvas.getContext('2d');
  drawFrame(ctx, view, world, screen, best);
  document.title = `VOIDPULSE — ${shotName}`;
} else {
  world.attract = true;
  requestAnimationFrame(frame);
}
