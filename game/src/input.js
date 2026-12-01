// VOIDPULSE — keyboard and mouse, read once a frame into one plain object
// the simulation steps from. WASD or arrows fly, the mouse aims, hold the
// mouse (or J) to fire, Space dashes, P pauses, M mutes, R restarts.

/** Keys that move the ship, as [x, y] unit steps. */
const MOVE_KEYS = {
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
};

/**
 * Attach listeners to `canvas` and return the live input state. `toField`
 * converts a mouse position in window pixels to arena coordinates.
 */
export function makeInput(canvas, toField) {
  const keys = new Set();
  const input = {
    mx: 0, my: 0,
    aimX: 0, aimY: 0,
    firing: false,
    dashQueued: false,
    restartQueued: false,
    pauseQueued: false,
    muteQueued: false,
    anyKeyQueued: false,
  };

  function refreshMove() {
    let x = 0;
    let y = 0;
    for (const code of keys) {
      const step = MOVE_KEYS[code];
      if (step) { x += step[0]; y += step[1]; }
    }
    const len = Math.hypot(x, y);
    input.mx = len > 0 ? x / len : 0;
    input.my = len > 0 ? y / len : 0;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    refreshMove();
    if (event.code === 'Space') { input.dashQueued = true; event.preventDefault(); }
    if (event.code === 'KeyR' || event.code === 'Enter') input.restartQueued = true;
    if (event.code === 'KeyP' || event.code === 'Escape') input.pauseQueued = true;
    if (event.code === 'KeyM') input.muteQueued = true;
    if (event.code === 'KeyJ') input.firing = true;
    input.anyKeyQueued = true;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    refreshMove();
    if (event.code === 'KeyJ') input.firing = false;
  });
  window.addEventListener('blur', () => {
    keys.clear();
    refreshMove();
    input.firing = false;
  });

  function aimFrom(event) {
    const p = toField(event.clientX, event.clientY);
    input.aimX = p.x;
    input.aimY = p.y;
  }
  canvas.addEventListener('mousemove', aimFrom);
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    aimFrom(event);
    input.firing = true;
    input.anyKeyQueued = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.firing = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return input;
}

/**
 * An autopilot-shaped input object the screenshot stager fills in by hand.
 * It carries the same fields as live input, so the simulation cannot tell
 * a staged scene from a played one.
 */
export function makePilotInput() {
  return {
    mx: 0, my: 0, aimX: 0, aimY: 0,
    firing: false, dashQueued: false,
    restartQueued: false, pauseQueued: false,
    muteQueued: false, anyKeyQueued: false,
  };
}
