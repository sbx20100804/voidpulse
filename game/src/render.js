// VOIDPULSE — everything the player sees: the neon arena, the ship, the
// swarm, the HUD, and the title, pause and game-over screens. One canvas,
// one fixed logical field, scaled to the window with letterboxing.

import { FIELD, FONT, PALETTE, PLAYER, WAVE } from './config.js';
import { makeRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

/** Stars that never move: one seeded scatter over the field. */
const STARS = (() => {
  const rng = makeRandom(20261201);
  const stars = [];
  for (let i = 0; i < 130; i += 1) {
    stars.push({
      x: rng() * FIELD.width,
      y: rng() * FIELD.height,
      r: 0.6 + rng() * 1.7,
      tw: rng() * Math.PI * 2,
    });
  }
  return stars;
})();

/** Size the canvas to the window and return the field-to-screen transform. */
export function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  const ox = (canvas.width - FIELD.width * scale) / 2;
  const oy = (canvas.height - FIELD.height * scale) / 2;
  return { scale, ox, oy, dpr, canvasWidth: canvas.width, canvasHeight: canvas.height };
}

function drawStars(ctx, time) {
  for (const s of STARS) {
    const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(time * 1.7 + s.tw));
    ctx.globalAlpha = a;
    ctx.fillStyle = PALETTE.star;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGrid(ctx) {
  ctx.strokeStyle = PALETTE.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= FIELD.width; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, FIELD.height); }
  for (let y = 0; y <= FIELD.height; y += 80) { ctx.moveTo(0, y); ctx.lineTo(FIELD.width, y); }
  ctx.stroke();
}

function drawShip(ctx, x, y, angle, colour, core, radius, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.shadowColor = colour;
  ctx.shadowBlur = 18;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(radius + 8, 0);
  ctx.lineTo(-radius * 0.8, radius * 0.85);
  ctx.lineTo(-radius * 0.35, 0);
  ctx.lineTo(-radius * 0.8, -radius * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(2, 0, radius * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEnemy(ctx, e) {
  const spec = { drifter: '#ff4fd8', dart: '#ff9a3d', spitter: '#b06bff' }[e.kind];
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.shadowColor = spec;
  ctx.shadowBlur = 16;
  ctx.fillStyle = spec;
  ctx.strokeStyle = spec;
  if (e.kind === 'drifter') {
    ctx.rotate(e.spin);
    ctx.beginPath();
    ctx.moveTo(0, -e.radius);
    ctx.lineTo(e.radius * 0.8, 0);
    ctx.lineTo(0, e.radius);
    ctx.lineTo(-e.radius * 0.8, 0);
    ctx.closePath();
    ctx.fill();
  } else if (e.kind === 'dart') {
    const angle = Math.atan2(e.vy, e.vx);
    ctx.rotate(angle);
    if (e.mode === 'telegraph') {
      ctx.globalAlpha = 0.45 + 0.45 * Math.sin(e.timer * 24);
      ctx.strokeStyle = '#ff4f6d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(e.radius + 26, 0);
      ctx.lineTo(e.radius + 6, 0);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.moveTo(e.radius + 6, 0);
    ctx.lineTo(-e.radius, e.radius * 0.8);
    ctx.lineTo(-e.radius * 0.4, 0);
    ctx.lineTo(-e.radius, -e.radius * 0.8);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.rotate(e.spin * 0.4);
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * e.radius;
      const py = Math.sin(a) * e.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, e.radius * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  if (e.hp > 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(e.x - 12, e.y - e.radius - 10, 24 * (e.hp / 2), 3);
  }
}

function drawBullets(ctx, world) {
  ctx.save();
  ctx.shadowColor = PALETTE.bullet;
  ctx.shadowBlur = 10;
  ctx.fillStyle = PALETTE.bullet;
  for (const b of world.bullets) {
    if (!b.active) continue;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawOrbs(ctx, world) {
  ctx.save();
  ctx.shadowColor = PALETTE.orb;
  ctx.shadowBlur = 14;
  ctx.fillStyle = PALETTE.orb;
  for (const o of world.orbs) {
    if (!o.active) continue;
    ctx.beginPath();
    ctx.arc(o.x, o.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(o.x, o.y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.orb;
  }
  ctx.restore();
}

function drawEffects(ctx, world) {
  for (const p of world.particles) {
    if (!p.active) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const t of world.texts) {
    if (!t.active) continue;
    ctx.globalAlpha = Math.min(1, t.life);
    ctx.font = `700 ${t.size}px ${FONT}`;
    ctx.fillStyle = t.colour;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

/** A little ship icon, used for the lives count in the HUD. */
function drawLifeIcon(ctx, x, y, size) {
  drawShip(ctx, x, y, -Math.PI / 2, PALETTE.player, PALETTE.playerCore, size, 1);
}

/** The HUD: score across the top, lives top-left, wave top-right. */
function drawHud(ctx, world, best) {
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // Lives, top-left, counted as ships.
  ctx.textAlign = 'left';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('SHIPS', 24, 34);
  for (let i = 0; i < world.lives; i += 1) {
    drawLifeIcon(ctx, 44 + i * 34, 56, 11);
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText(`BEST ${Math.max(best, world.score)}`, 24, 92);

  // Score, top-centre, big and impossible to miss.
  ctx.textAlign = 'center';
  ctx.font = `800 44px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.shadowColor = PALETTE.player;
  ctx.shadowBlur = 14;
  ctx.fillText(String(world.score).padStart(6, '0'), FIELD.width / 2, 52);
  ctx.shadowBlur = 0;
  ctx.font = `700 14px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('SCORE', FIELD.width / 2, 74);

  // Combo meter under the score.
  if (world.comboMult > 1) {
    ctx.font = `800 20px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`COMBO x${world.comboMult}`, FIELD.width / 2, 102);
    const w = 120 * (world.comboTimer / 3);
    ctx.fillStyle = 'rgba(255,217,77,0.25)';
    ctx.fillRect(FIELD.width / 2 - 60, 110, 120, 5);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(FIELD.width / 2 - 60, 110, w, 5);
  }

  // Wave, top-right.
  ctx.textAlign = 'right';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`WAVE ${world.wave}`, FIELD.width - 24, 46);
  ctx.font = `600 14px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  const left = world.toSpawn + world.enemies.filter((e) => e.active).length;
  ctx.fillText(world.breather > 0 ? 'NEXT WAVE INCOMING' : `${left} HOSTILES LEFT`, FIELD.width - 24, 70);

  // Dash cooldown, bottom-centre.
  const p = world.player;
  const ready = p.dashCooldown <= 0;
  ctx.textAlign = 'center';
  ctx.font = `700 13px ${FONT}`;
  ctx.fillStyle = ready ? PALETTE.player : PALETTE.muted;
  ctx.fillText(ready ? 'DASH READY — SPACE' : 'DASH RECHARGING', FIELD.width / 2, FIELD.height - 18);
  ctx.fillStyle = 'rgba(61,242,255,0.25)';
  ctx.fillRect(FIELD.width / 2 - 70, FIELD.height - 12, 140, 4);
  ctx.fillStyle = PALETTE.player;
  ctx.fillRect(FIELD.width / 2 - 70, FIELD.height - 12, 140 * (1 - p.dashCooldown / 2.5), 4);
  ctx.restore();
}

function dimPanel(ctx) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

function centreText(ctx, text, y, size, colour, weight) {
  ctx.font = `${weight || 800} ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = colour;
  ctx.fillText(text, FIELD.width / 2, y);
}

function drawTitle(ctx, world, best) {
  dimPanel(ctx);
  ctx.save();
  ctx.shadowColor = PALETTE.player;
  ctx.shadowBlur = 26;
  centreText(ctx, 'VOIDPULSE', 218, 84, PALETTE.text, 900);
  ctx.restore();
  centreText(ctx, 'A NEON ARENA ARCADE', 258, 20, PALETTE.player, 700);
  centreText(ctx, 'Fly the ship. Break the swarm. Graze danger for bonus points.', 316, 20, PALETTE.muted, 600);
  centreText(ctx, 'WASD / ARROWS — fly      MOUSE — aim      HOLD CLICK — fire', 356, 19, PALETTE.text, 600);
  centreText(ctx, 'SPACE — dash through foes to ram them      P — pause      M — mute', 388, 19, PALETTE.text, 600);
  centreText(ctx, 'Kills build a combo up to x5 — keep it alive. A near miss pays GRAZE +25.', 420, 18, PALETTE.gold, 600);
  centreText(ctx, 'You have 3 ships. Clear a wave for a bonus, then the next wave hits harder.', 448, 18, PALETTE.muted, 600);
  if (best > 0) centreText(ctx, `BEST  ${best}`, 500, 22, PALETTE.gold, 800);
  ctx.save();
  ctx.globalAlpha = 0.65 + 0.35 * Math.sin(world.time * 3);
  centreText(ctx, 'CLICK OR PRESS ANY KEY TO LAUNCH', 566, 24, PALETTE.text, 800);
  ctx.restore();
}

function drawPause(ctx) {
  dimPanel(ctx);
  centreText(ctx, 'PAUSED', 320, 64, PALETTE.text, 900);
  centreText(ctx, 'P or ESC to resume — R to restart the run', 380, 20, PALETTE.muted, 600);
}

function drawOver(ctx, world, best) {
  dimPanel(ctx);
  centreText(ctx, 'GAME OVER', 250, 72, '#ff4f6d', 900);
  centreText(ctx, 'FINAL SCORE', 322, 18, PALETTE.muted, 700);
  ctx.save();
  ctx.shadowColor = PALETTE.gold;
  ctx.shadowBlur = 20;
  centreText(ctx, String(world.score), 396, 64, PALETTE.gold, 900);
  ctx.restore();
  const line = world.score >= best && world.score > 0 ? 'NEW BEST!' : `BEST  ${best}`;
  centreText(ctx, line, 446, 22, world.score >= best && world.score > 0 ? PALETTE.gold : PALETTE.muted, 800);
  centreText(ctx, `You reached WAVE ${world.wave}  ·  ${world.kills} kills  ·  ${world.grazes} grazes`, 492, 19, PALETTE.text, 600);
  ctx.save();
  ctx.globalAlpha = 0.65 + 0.35 * Math.sin(world.time * 3);
  centreText(ctx, 'PRESS R OR CLICK TO FLY AGAIN', 566, 24, PALETTE.text, 800);
  ctx.restore();
}

/** Paint one frame of `world` on `ctx` for the given screen. */
export function drawFrame(ctx, view, world, screen, best) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, view.canvasWidth, view.canvasHeight);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, FIELD.width, FIELD.height);
  ctx.clip();
  if (world.shake > 0) {
    // A deterministic wobble, keyed to the simulation clock, so a staged
    // frame renders the same way every time it is taken.
    const s = world.shake * 14;
    const t = Math.floor(world.time * 60);
    const jx = Math.sin(t * 127.1) * 43758.5453;
    const jy = Math.sin(t * 311.7) * 12543.1234;
    ctx.translate((jx - Math.floor(jx) - 0.5) * s, (jy - Math.floor(jy) - 0.5) * s);
  }
  drawGrid(ctx);
  drawStars(ctx, world.time);
  if (screen !== SCREEN_TITLE) {
    drawBullets(ctx, world);
    drawOrbs(ctx, world);
    for (const e of world.enemies) if (e.active) drawEnemy(ctx, e);
    if (!world.over) {
      const p = world.player;
      const blink = p.invuln > 0 && Math.floor(world.time * 14) % 2 === 0;
      const dashGlow = p.dashTimer > 0 ? 0.6 : 1;
      drawShip(ctx, p.x, p.y, p.angle, PALETTE.player, PALETTE.playerCore, PLAYER.radius, blink ? 0.35 : dashGlow);
      if (p.dashTimer > 0) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        drawShip(ctx, p.x - p.vx * 0.03, p.y - p.vy * 0.03, p.angle, PALETTE.player, PALETTE.playerCore, PLAYER.radius, 1);
        ctx.restore();
      }
    }
    drawEffects(ctx, world);
    drawHud(ctx, world, best);
  } else {
    for (const e of world.enemies) if (e.active) drawEnemy(ctx, e);
    drawEffects(ctx, world);
  }
  if (screen === SCREEN_TITLE) drawTitle(ctx, world, best);
  else if (screen === SCREEN_PAUSE) drawPause(ctx);
  else if (screen === SCREEN_OVER) drawOver(ctx, world, best);
  else if (world.breather > 0 && !world.over) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, world.breather);
    centreText(ctx, `WAVE ${world.wave} CLEAR`, 300, 44, PALETTE.gold, 900);
    ctx.restore();
  }
  ctx.restore();
}
