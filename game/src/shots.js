// VOIDPULSE — screenshot scenes. Each one plays the real rules forward
// from a fresh world for a fixed stretch, steered by a simple autopilot,
// so the frame is what a short game really looks like and the same seed
// always gives the same frame. Nothing here edits pixels: the renderer
// paints the staged state exactly as it paints live play.
import { FIELD, STEP } from './config.js';
import { makePilotInput } from './input.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { resetWorld, stepAttract, stepWorld } from './world.js';

const TITLE_SECONDS = 7;
const PLAY_SECONDS = 45;
const END_LIMIT_SECONDS = 300;
const SAMPLE = STEP;

/** Closest live foe to the ship, or null when the field is empty. */
function nearestEnemy(world) {
  const p = world.player;
  let best = null;
  let bestD = Infinity;
  for (const e of world.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best === null ? null : { enemy: best, dist: bestD };
}

/**
 * One autopilot decision. `skill` 1 plays well: it keeps its distance,
 * leads its shots and dashes through a foe that gets too close. `skill` 0
 * plays carelessly: it drifts, aims wide and never dashes, so it is caught
 * out once the swarm thickens — as a hurried player is.
 */
function autopilot(world, skill) {
  const p = world.player;
  const input = makePilotInput();
  const near = nearestEnemy(world);
  if (near === null) {
    input.mx = (FIELD.width / 2 - p.x) / 400;
    input.my = (FIELD.height / 2 - p.y) / 400;
    input.aimX = p.x;
    input.aimY = p.y - 10;
    return input;
  }
  const { enemy, dist } = near;
  const awayX = (p.x - enemy.x) / Math.max(1, dist);
  const awayY = (p.y - enemy.y) / Math.max(1, dist);

  if (skill === 1) {
    // Hold a ring around the nearest foe: back off when it crowds in,
    // close in when it is far, and always keep the centre in reach.
    const want = dist < 170 ? 1 : dist > 320 ? -0.7 : 0;
    let mx = awayX * want + (FIELD.width / 2 - p.x) / 900;
    let my = awayY * want + (FIELD.height / 2 - p.y) / 900;
    const len = Math.hypot(mx, my) || 1;
    input.mx = mx / len;
    input.my = my / len;
    // Lead the shot by the bullet's travel time.
    const travel = dist / 760;
    input.aimX = enemy.x + enemy.vx * travel;
    input.aimY = enemy.y + enemy.vy * travel;
    input.firing = true;
    if (dist < 95 && p.dashCooldown <= 0) input.dashQueued = true;
  } else {
    // Careless: drift toward the foe, aim a wide miss, never dash.
    input.mx = -awayX * 0.35;
    input.my = -awayY * 0.35;
    input.aimX = enemy.x + 220;
    input.aimY = enemy.y - 160;
    input.firing = true;
  }
  return input;
}

/** How many foes are on screen right now. */
function foeCount(world) {
  let foes = 0;
  for (const e of world.enemies) if (e.active) foes += 1;
  return foes;
}

/** How many foes and bullets must be on screen for a play shot to count. */
function actionOnScreen(world) {
  let shots = 0;
  for (const b of world.bullets) if (b.active) shots += 1;
  return foeCount(world) >= 3 && shots >= 1;
}

/**
 * Set `world` to the named scene (start, play, battle or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 * A play scene stops mid-wave-2 with the field busy; a battle scene holds
 * out for wave 3, where darts and faster drifters crowd the ship.
 */
export function stageShot(name, world, seed) {
  resetWorld(world, seed);
  if (name !== 'play' && name !== 'battle' && name !== 'end') {
    world.attract = true;
    for (let i = 0; i < TITLE_SECONDS / SAMPLE; i += 1) stepAttract(world, SAMPLE);
    return { screen: SCREEN_TITLE, best: 1250 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const skill = name === 'end' ? 0 : 1;
  const targetWave = name === 'battle' ? 3 : 2;
  let best = 0;
  let enteredAt = null;
  for (let i = 0; i < limit / SAMPLE; i += 1) {
    const events = stepWorld(world, SAMPLE, autopilot(world, skill));
    if (world.score > best) best = world.score;
    if (events.gameOver) break;
    if (name !== 'end' && world.wave >= targetWave) {
      // Catch the target wave a few seconds in, once the swarm is
      // mid-field, rather than at its first quiet second or a later wave.
      if (enteredAt === null) enteredAt = world.time;
      const settled = world.time - enteredAt >= 4 && foeCount(world) >= 2;
      if (settled || actionOnScreen(world)) break;
    }
  }
  const over = world.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: Math.max(best, world.score) };
}
