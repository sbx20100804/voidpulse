// VOIDPULSE — the simulation: one ship, a swarm that grows wave by wave,
// and a score that pays for risk. Fixed-step, seeded, and free of any I/O,
// so the same inputs from the same seed always play the same game.
//
// Risk pays twice: a kill feeds a combo multiplier that grows with quick
// kills, and a foe that slips past close enough to touch without hitting
// pays a graze bonus. Dashing through a foe destroys it, but the dash has
// a cooldown, so it is a gamble, not a crutch.

import {
  BULLET, COMBO, ENEMY, FIELD, GRAZE_POINTS, GRAZE_RADIUS, LIVES, ORB,
  PLAYER, POOL, RAM_POINTS, WAVE,
} from './config.js';
import { makeRandom, pick, range } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WAVE_CLEAR = 4;

const KINDS = ['drifter', 'dart', 'spitter'];
const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** A fresh, empty world. `seed` drives every spawn, so scenes repeat. */
export function makeWorld(seed) {
  const world = {
    rng: makeRandom(seed),
    time: 0,
    score: 0,
    lives: LIVES,
    wave: 1,
    over: false,
    attract: false,
    breather: 0,
    shake: 0,
    comboCount: 0,
    comboTimer: 0,
    comboMult: 1,
    kills: 0,
    grazes: 0,
    spawned: 0,
    toSpawn: 0,
    spawnTimer: 0,
    player: {
      x: FIELD.width / 2, y: FIELD.height / 2,
      vx: 0, vy: 0, angle: -Math.PI / 2,
      fireTimer: 0, dashTimer: 0, dashCooldown: 0, invuln: 0,
    },
    bullets: [],
    enemies: [],
    orbs: [],
    particles: [],
    texts: [],
  };
  for (let i = 0; i < POOL.bullets; i += 1) world.bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  for (let i = 0; i < POOL.enemies; i += 1) world.enemies.push(blankEnemy());
  for (let i = 0; i < POOL.orbs; i += 1) world.orbs.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 });
  for (let i = 0; i < POOL.particles; i += 1) world.particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, colour: '#fff', size: 2 });
  for (let i = 0; i < POOL.texts; i += 1) world.texts.push({ active: false, x: 0, y: 0, life: 0, text: '', colour: '#fff', size: 16 });
  startWave(world);
  return world;
}

function blankEnemy() {
  return {
    active: false, kind: 'drifter', x: 0, y: 0, vx: 0, vy: 0,
    hp: 1, radius: 18, speed: 80, score: 100,
    mode: 'drift', timer: 0, fireTimer: 0, grazed: false, spin: 0,
  };
}

/** Begin the current wave: count its swarm and prime the first spawn. */
function startWave(world) {
  world.toSpawn = WAVE.baseCount + WAVE.perWave * world.wave;
  world.spawned = 0;
  world.spawnTimer = 0.6;
}

/** Which kinds may appear in this wave: darts from wave 2, spitters from 4. */
function kindForWave(world) {
  const roll = world.rng();
  if (world.wave >= 4 && roll < 0.2) return 'spitter';
  if (world.wave >= 2 && roll < 0.45) return 'dart';
  return 'drifter';
}

function freeSlot(pool) {
  for (const slot of pool) if (!slot.active) return slot;
  return null;
}

/** Put one foe on a random edge, well away from the ship. */
function spawnEnemy(world) {
  const slot = freeSlot(world.enemies);
  if (!slot) return;
  const kind = kindForWave(world);
  const spec = ENEMY[kind];
  const p = world.player;
  let x = 0;
  let y = 0;
  for (let tries = 0; tries < 12; tries += 1) {
    const edge = Math.floor(world.rng() * 4);
    if (edge === 0) { x = range(world.rng, 30, FIELD.width - 30); y = -30; }
    else if (edge === 1) { x = range(world.rng, 30, FIELD.width - 30); y = FIELD.height + 30; }
    else if (edge === 2) { x = -30; y = range(world.rng, 30, FIELD.height - 30); }
    else { x = FIELD.width + 30; y = range(world.rng, 30, FIELD.height - 30); }
    if (dist(x, y, p.x, p.y) > 280) break;
  }
  slot.active = true;
  slot.kind = kind;
  slot.x = x; slot.y = y; slot.vx = 0; slot.vy = 0;
  slot.hp = spec.hp;
  slot.radius = spec.radius;
  slot.speed = spec.speed + world.wave * 5 + range(world.rng, -8, 8);
  slot.score = spec.score;
  slot.mode = 'drift';
  slot.timer = range(world.rng, 0.5, 1.4);
  slot.fireTimer = range(world.rng, 1.2, 2.4);
  slot.grazed = false;
  slot.spin = world.rng() * TAU;
  world.spawned += 1;
  world.toSpawn -= 1;
}

function burst(world, x, y, colour, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const p = freeSlot(world.particles);
    if (!p) return;
    const a = world.rng() * TAU;
    const v = range(world.rng, speed * 0.3, speed);
    p.active = true;
    p.x = x; p.y = y;
    p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
    p.life = p.maxLife = range(world.rng, 0.35, 0.8);
    p.colour = colour;
    p.size = range(world.rng, 2, 5);
  }
}

function floatText(world, x, y, text, colour, size) {
  const t = freeSlot(world.texts);
  if (!t) return;
  t.active = true;
  t.x = x; t.y = y;
  t.life = 1.1;
  t.text = text;
  t.colour = colour;
  t.size = size || 17;
}

/** Add points, folding the combo multiplier in. */
function award(world, base, x, y, label) {
  const points = base * world.comboMult;
  world.score += points;
  if (label) floatText(world, x, y, `${label} +${points}`, '#ffd94d', 17);
  return points;
}

/** A kill feeds the combo: quick kills step the multiplier up to x5. */
function feedCombo(world) {
  world.comboCount += 1;
  world.comboTimer = COMBO.window;
  world.comboMult = Math.min(COMBO.max, 1 + Math.floor(world.comboCount / COMBO.perStep));
}

function destroyEnemy(world, enemy, events, byRam) {
  enemy.active = false;
  world.kills += 1;
  feedCombo(world);
  const colour = ENEMY[enemy.kind].colour;
  burst(world, enemy.x, enemy.y, colour, 18, 260);
  award(world, byRam ? RAM_POINTS : enemy.score, enemy.x, enemy.y, byRam ? 'RAM!' : null);
  events.kills += 1;
  if (byRam) events.rams += 1;
}

/** The ship takes a hit: lose a life, clear nearby orbs, brief shelter. */
function hurtPlayer(world, events) {
  if (world.player.invuln > 0 || world.player.dashTimer > 0 || world.over) return;
  world.lives -= 1;
  world.comboCount = 0;
  world.comboMult = 1;
  world.comboTimer = 0;
  world.shake = 0.45;
  world.player.invuln = PLAYER.invulnerableAfterHit;
  burst(world, world.player.x, world.player.y, '#3df2ff', 26, 320);
  for (const orb of world.orbs) {
    if (orb.active && dist(orb.x, orb.y, world.player.x, world.player.y) < 260) orb.active = false;
  }
  events.hits += 1;
  if (world.lives <= 0) {
    world.over = true;
    world.shake = 0.9;
    burst(world, world.player.x, world.player.y, '#3df2ff', 60, 420);
    events.gameOver = true;
  }
}

function stepPlayer(world, dt, input, events) {
  const p = world.player;
  p.invuln = Math.max(0, p.invuln - dt);
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);

  if (input.dashQueued && p.dashCooldown <= 0 && p.dashTimer <= 0) {
    p.dashTimer = PLAYER.dashTime;
    p.dashCooldown = PLAYER.dashCooldown;
    events.dashes += 1;
  }
  input.dashQueued = false;

  const dx = input.aimX - p.x;
  const dy = input.aimY - p.y;
  if (dx * dx + dy * dy > 4) p.angle = Math.atan2(dy, dx);

  if (p.dashTimer > 0) {
    p.dashTimer -= dt;
    p.vx = Math.cos(p.angle) * PLAYER.dashSpeed;
    p.vy = Math.sin(p.angle) * PLAYER.dashSpeed;
  } else {
    p.vx += input.mx * PLAYER.accel * dt;
    p.vy += input.my * PLAYER.accel * dt;
    p.vx *= Math.pow(PLAYER.drag, dt * 60);
    p.vy *= Math.pow(PLAYER.drag, dt * 60);
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > PLAYER.maxSpeed) {
      p.vx = (p.vx / speed) * PLAYER.maxSpeed;
      p.vy = (p.vy / speed) * PLAYER.maxSpeed;
    }
  }
  p.x = Math.min(FIELD.width - PLAYER.radius, Math.max(PLAYER.radius, p.x + p.vx * dt));
  p.y = Math.min(FIELD.height - PLAYER.radius, Math.max(PLAYER.radius, p.y + p.vy * dt));

  p.fireTimer -= dt;
  if (input.firing && p.fireTimer <= 0) {
    const b = freeSlot(world.bullets);
    if (b) {
      b.active = true;
      b.x = p.x + Math.cos(p.angle) * (PLAYER.radius + 6);
      b.y = p.y + Math.sin(p.angle) * (PLAYER.radius + 6);
      b.vx = Math.cos(p.angle) * BULLET.speed;
      b.vy = Math.sin(p.angle) * BULLET.speed;
      b.life = BULLET.life;
      p.fireTimer = PLAYER.fireInterval;
      events.shots += 1;
    }
  }
}

function stepEnemies(world, dt, events) {
  const p = world.player;
  for (const e of world.enemies) {
    if (!e.active) continue;
    e.spin += dt * 2;
    const d = Math.max(1, dist(e.x, e.y, p.x, p.y));
    const ux = (p.x - e.x) / d;
    const uy = (p.y - e.y) / d;

    if (e.kind === 'dart') {
      e.timer -= dt;
      if (e.mode === 'drift') {
        e.vx = ux * e.speed * 0.55;
        e.vy = uy * e.speed * 0.55;
        if (e.timer <= 0) { e.mode = 'telegraph'; e.timer = 0.55; }
      } else if (e.mode === 'telegraph') {
        e.vx *= 0.9; e.vy *= 0.9;
        if (e.timer <= 0) {
          e.mode = 'charge';
          e.timer = 0.7;
          e.vx = ux * e.speed * 3.1;
          e.vy = uy * e.speed * 3.1;
        }
      } else {
        if (e.timer <= 0) { e.mode = 'drift'; e.timer = range(world.rng, 0.8, 1.6); }
      }
    } else if (e.kind === 'spitter') {
      e.fireTimer -= dt;
      const want = 270;
      const push = d < want ? -1 : 1;
      const tangent = 0.6;
      e.vx = (ux * push + -uy * tangent) * e.speed;
      e.vy = (uy * push + ux * tangent) * e.speed;
      if (e.fireTimer <= 0 && d < 560 && !world.over) {
        e.fireTimer = range(world.rng, 1.9, 2.6);
        const orb = freeSlot(world.orbs);
        if (orb) {
          orb.active = true;
          orb.x = e.x; orb.y = e.y;
          orb.vx = ux * ORB.speed; orb.vy = uy * ORB.speed;
          orb.life = ORB.life;
        }
      }
    } else {
      e.vx = ux * e.speed;
      e.vy = uy * e.speed;
    }

    e.x += e.vx * dt;
    e.y += e.vy * dt;

    // A graze: close enough to feel, far enough to live. Pays once per foe.
    if (!e.grazed && !world.over && d < GRAZE_RADIUS + e.radius && d > PLAYER.radius + e.radius) {
      e.grazed = true;
      world.grazes += 1;
      world.score += GRAZE_POINTS;
      floatText(world, p.x, p.y - 26, `GRAZE +${GRAZE_POINTS}`, '#3df2ff', 16);
      burst(world, p.x, p.y, '#3df2ff', 6, 120);
      events.grazes += 1;
    }
  }
}

function stepBullets(world, dt, events) {
  for (const b of world.bullets) {
    if (!b.active) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
      b.active = false;
      continue;
    }
    for (const e of world.enemies) {
      if (!e.active) continue;
      if (dist(b.x, b.y, e.x, e.y) < e.radius + BULLET.radius) {
        b.active = false;
        e.hp -= 1;
        burst(world, b.x, b.y, '#ffe95e', 4, 140);
        if (e.hp <= 0) destroyEnemy(world, e, events, false);
        break;
      }
    }
  }
}

function stepOrbs(world, dt, events) {
  const p = world.player;
  for (const orb of world.orbs) {
    if (!orb.active) continue;
    orb.x += orb.vx * dt;
    orb.y += orb.vy * dt;
    orb.life -= dt;
    if (orb.life <= 0 || orb.x < -20 || orb.x > FIELD.width + 20 || orb.y < -20 || orb.y > FIELD.height + 20) {
      orb.active = false;
      continue;
    }
    if (!world.over && dist(orb.x, orb.y, p.x, p.y) < ORB.radius + PLAYER.radius) {
      orb.active = false;
      hurtPlayer(world, events);
    }
  }
}

/** Ship against swarm: a dashing ship rams, any other touch hurts. */
function stepCollisions(world, events) {
  if (world.over) return;
  const p = world.player;
  for (const e of world.enemies) {
    if (!e.active) continue;
    const d = dist(e.x, e.y, p.x, p.y);
    if (d >= PLAYER.radius + e.radius) continue;
    if (p.dashTimer > 0) destroyEnemy(world, e, events, true);
    else hurtPlayer(world, events);
    if (world.over) return;
  }
}

function stepSpawner(world, dt) {
  if (world.over || world.breather > 0) return;
  if (world.toSpawn > 0) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      spawnEnemy(world);
      const interval = Math.max(WAVE.spawnIntervalMin, WAVE.spawnInterval * Math.pow(WAVE.spawnSpeedUp, world.wave - 1));
      world.spawnTimer = interval * range(world.rng, 0.7, 1.3);
    }
  }
}

function stepEffects(world, dt) {
  for (const p of world.particles) {
    if (!p.active) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt;
    if (p.life <= 0) p.active = false;
  }
  for (const t of world.texts) {
    if (!t.active) continue;
    t.y -= 34 * dt;
    t.life -= dt;
    if (t.life <= 0) t.active = false;
  }
  world.shake = Math.max(0, world.shake - dt);
}

/** One fixed step. Returns the frame's events for sound and the HUD. */
export function stepWorld(world, dt, input) {
  const events = { shots: 0, kills: 0, grazes: 0, hits: 0, dashes: 0, rams: 0, gameOver: false, waveClear: false };
  if (world.over) {
    stepEffects(world, dt);
    return events;
  }
  world.time += dt;

  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) {
      world.comboCount = 0;
      world.comboMult = 1;
    }
  }

  if (world.breather > 0) {
    world.breather -= dt;
    if (world.breather <= 0) {
      world.wave += 1;
      startWave(world);
    }
  }

  stepPlayer(world, dt, input, events);
  stepEnemies(world, dt, events);
  stepBullets(world, dt, events);
  stepOrbs(world, dt, events);
  stepCollisions(world, events);
  stepSpawner(world, dt);
  stepEffects(world, dt);

  const anyAlive = world.enemies.some((e) => e.active);
  if (!world.over && world.toSpawn === 0 && world.spawned > 0 && !anyAlive && world.breather <= 0) {
    const bonus = WAVE.clearBonus * world.wave;
    world.score += bonus;
    floatText(world, FIELD.width / 2, FIELD.height / 2 - 40, `WAVE ${world.wave} CLEAR  +${bonus}`, '#ffd94d', 26);
    world.breather = WAVE.breather;
    events.waveClear = true;
  }
  return events;
}

/** Reset for a new run, keeping the same seed stream shape. */
export function resetWorld(world, seed) {
  const fresh = makeWorld(seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
}

/**
 * Attract mode: drifters wander the field behind the title screen, no ship,
 * no score. The title shot stages this so the menu sits over a living sky.
 */
export function stepAttract(world, dt) {
  world.time += dt;
  if (world.toSpawn <= 0 && !world.enemies.some((e) => e.active)) {
    world.toSpawn = 6;
    world.spawnTimer = 0.2;
  }
  if (world.toSpawn > 0) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      const slot = freeSlot(world.enemies);
      if (slot) {
        const a = world.rng() * TAU;
        slot.active = true;
        slot.kind = 'drifter';
        slot.x = range(world.rng, 60, FIELD.width - 60);
        slot.y = -30;
        slot.vx = Math.cos(a) * 40;
        slot.vy = range(world.rng, 30, 70);
        slot.hp = 1;
        slot.radius = ENEMY.drifter.radius;
        slot.speed = 60;
        slot.score = 0;
        slot.mode = 'drift';
        slot.timer = 0;
        slot.fireTimer = 0;
        slot.grazed = true;
        slot.spin = world.rng() * TAU;
      }
      world.spawned += 1;
      world.toSpawn -= 1;
      world.spawnTimer = 0.5;
    }
  }
  for (const e of world.enemies) {
    if (!e.active) continue;
    e.spin += dt * 2;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (e.y > FIELD.height + 40 || e.x < -40 || e.x > FIELD.width + 40) e.active = false;
  }
  stepEffects(world, dt);
}
