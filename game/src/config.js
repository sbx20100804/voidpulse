// VOIDPULSE — every tuning number and colour in one place.
// The arena is a fixed 1280x720 logical space; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 14,
  accel: 2600,
  maxSpeed: 390,
  drag: 0.86,
  fireInterval: 0.13,
  dashSpeed: 980,
  dashTime: 0.18,
  dashCooldown: 2.5,
  invulnerableAfterHit: 1.6,
};

export const BULLET = { speed: 760, radius: 4, life: 0.9 };

export const ENEMY = {
  drifter: { radius: 18, hp: 1, speed: 78, score: 100, colour: '#ff4fd8' },
  dart: { radius: 14, hp: 1, speed: 150, chargeSpeed: 470, score: 150, colour: '#ff9a3d' },
  spitter: { radius: 20, hp: 2, speed: 62, score: 200, colour: '#b06bff' },
};

/** Enemy bullets spat by spitters. */
export const ORB = { speed: 175, radius: 7, life: 6 };

/** How a wave is built: base head-count plus this many per wave number. */
export const WAVE = {
  baseCount: 7,
  perWave: 3,
  spawnInterval: 0.85,
  spawnIntervalMin: 0.28,
  spawnSpeedUp: 0.92,
  clearBonus: 250,
  breather: 3.0,
};

export const COMBO = { window: 3.0, perStep: 4, max: 5 };

/** A foe that slips past within this distance pays a graze bonus. */
export const GRAZE_RADIUS = 52;
export const GRAZE_POINTS = 25;
/** Dashing through a foe destroys it and pays this, before the multiplier. */
export const RAM_POINTS = 150;

export const LIVES = 3;
export const POOL = { bullets: 96, enemies: 48, orbs: 64, particles: 320, texts: 32 };

export const PALETTE = {
  backdrop: '#07060f',
  star: '#8f9bb3',
  grid: '#141231',
  player: '#3df2ff',
  playerCore: '#eafcff',
  bullet: '#ffe95e',
  orb: '#ff5e7a',
  panel: 'rgba(10, 8, 26, 0.72)',
  text: '#f2f4ff',
  muted: '#8b93b8',
  gold: '#ffd94d',
  danger: '#ff4f6d',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'voidpulse.best';
