// Keyboard and pointer input. Held keys give a movement vector and a sprint flag; one-shot
// presses (shoot, pass, confirm, pause) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. The pointer aims: moving it
// sets the point shots are aimed at, and pressing it during play shoots toward it.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SHOOT = 4;
export const ACTION_PASS = 8;

const KEYS = {
  left: new Set(['ArrowLeft', 'KeyA']),
  right: new Set(['ArrowRight', 'KeyD']),
  up: new Set(['ArrowUp', 'KeyW']),
  down: new Set(['ArrowDown', 'KeyS']),
  sprint: new Set(['ShiftLeft', 'ShiftRight']),
  shoot: new Set(['Space', 'KeyJ']),
  pass: new Set(['KeyK', 'KeyX']),
  confirm: new Set(['Enter']),
  pause: new Set(['KeyP', 'Escape']),
};

function bucket(code) {
  for (const name of Object.keys(KEYS)) if (KEYS[name].has(code)) return name;
  return null;
}

/**
 * Create the input reader bound to a canvas. `toField(clientX, clientY)` converts pointer
 * positions into playfield coordinates.
 */
export function createInput(canvas, toField) {
  const held = { left: false, right: false, up: false, down: false, sprint: false };
  let actions = 0;
  let aim = null; // last pointer position in field coordinates, or null if never moved
  let pointerShot = false;

  window.addEventListener('keydown', (event) => {
    const name = bucket(event.code);
    if (name === null) return;
    if (name in held) held[name] = true;
    else if (!event.repeat) {
      if (name === 'shoot') actions |= ACTION_SHOOT;
      else if (name === 'pass') actions |= ACTION_PASS;
      else if (name === 'confirm') actions |= ACTION_CONFIRM;
      else if (name === 'pause') actions |= ACTION_PAUSE;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const name = bucket(event.code);
    if (name !== null && name in held) held[name] = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    for (const name of Object.keys(held)) held[name] = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    aim = toField(event.clientX, event.clientY);
  });
  canvas.addEventListener('pointerdown', (event) => {
    aim = toField(event.clientX, event.clientY);
    pointerShot = true;
    actions |= ACTION_CONFIRM; // a click also starts or restarts, like Enter
  });

  return {
    /** The held movement direction, normalised: {x, y} each in -1..1. */
    move() {
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (x === 0 || y === 0) return { x, y };
      const inv = Math.SQRT1_2;
      return { x: x * inv, y: y * inv };
    },
    sprint() {
      return held.sprint;
    },
    /** The pointer's aim point in field coordinates, or null. */
    aim() {
      return aim;
    },
    /** True once if the pointer was pressed since the last call (a shot, during play). */
    takePointerShot() {
      const taken = pointerShot;
      pointerShot = false;
      return taken;
    },
    /** The one-shot key presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
