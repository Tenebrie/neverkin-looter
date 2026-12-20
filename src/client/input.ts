import type { Vec2 } from '../sim/world.ts';

/** Physical key positions, so movement works on any keyboard layout. */
const MOVE_KEYS: Readonly<Record<string, Vec2>> = {
  KeyW: { x: 0, y: -1 },
  KeyA: { x: -1, y: 0 },
  KeyS: { x: 0, y: 1 },
  KeyD: { x: 1, y: 0 },
};

export interface Input {
  /** The direction held right now. Opposite keys cancel out. */
  move(): Vec2;
  /** The mouse position in the window. */
  pointer(): Vec2;
}

export function createInput(): Input {
  const held = new Set<string>();
  let pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  window.addEventListener('keydown', (event) => {
    // Leave shortcuts alone. macOS also never reports keyup for keys held with Cmd.
    if (!event.metaKey && !event.ctrlKey) held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  // The window misses keyup while unfocused, which would leave the player running.
  window.addEventListener('blur', () => held.clear());
  window.addEventListener('pointermove', (event) => {
    pointer = { x: event.clientX, y: event.clientY };
  });

  return {
    move() {
      const move = { x: 0, y: 0 };
      for (const [code, direction] of Object.entries(MOVE_KEYS)) {
        if (!held.has(code)) continue;
        move.x += direction.x;
        move.y += direction.y;
      }
      return move;
    },
    pointer: () => pointer,
  };
}
