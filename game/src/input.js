// Keyboard and mouse input. The held keys become the same four controls the
// AI produces — throttle, brake, steer, handbrake — and discrete presses
// (start, pause, mute) are queued as actions the main loop takes once.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const KEYMAP = {
  ArrowUp: 'throttle',
  KeyW: 'throttle',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'handbrake',
  ShiftLeft: 'handbrake',
  ShiftRight: 'handbrake',
};

export function createInput(canvas) {
  const held = { throttle: false, brake: false, left: false, right: false, handbrake: false };
  let actions = 0;
  const mouse = { down: false, x: 0, y: 0 };

  window.addEventListener('keydown', (event) => {
    const name = KEYMAP[event.code];
    if (name) {
      held[name] = true;
      event.preventDefault();
    }
    if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => {
    const name = KEYMAP[event.code];
    if (name) held[name] = false;
  });
  window.addEventListener('blur', () => {
    for (const key of Object.keys(held)) held[key] = false;
    mouse.down = false;
  });

  function toLocal(event) {
    // Convert a pointer position to field coordinates, undoing the renderer's
    // fit-and-centre view so the mouse steers at the car it points at.
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  }
  canvas.addEventListener('pointerdown', (event) => {
    mouse.down = true;
    Object.assign(mouse, toLocal(event));
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (mouse.down) Object.assign(mouse, toLocal(event));
  });
  window.addEventListener('pointerup', () => {
    mouse.down = false;
  });

  return {
    /**
     * The player's controls this frame. With the mouse held, the car throttles
     * and steers toward the pointer; otherwise the keys rule.
     */
    control(playerCar) {
      let steer = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      let throttle = held.throttle ? 1 : 0;
      if (mouse.down && playerCar) {
        const dx = mouse.x - playerCar.x;
        throttle = 1;
        steer = Math.max(-1, Math.min(1, dx / 130));
      }
      return { throttle, brake: held.brake ? 1 : 0, steer, handbrake: held.handbrake };
    },
    /** Take (and clear) the queued one-shot actions. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
