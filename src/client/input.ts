import type { Vec2 } from '../sim/world.ts';

/** Physical key positions, so movement works on any keyboard layout. */
const MOVE_KEYS: Readonly<Record<string, Vec2>> = {
  KeyW: { x: 0, y: -1 },
  KeyA: { x: -1, y: 0 },
  KeyS: { x: 0, y: 1 },
  KeyD: { x: 1, y: 0 },
};

const INTERACT_KEY = 'KeyE';
const RECALL_KEY = 'KeyT';

/**
 * How many ticks a click is remembered, so clicking just before an attack ends still starts the
 * next one. Must be shorter than any attack, or one click could start two.
 */
const CLICK_MEMORY_TICKS = 9;

export interface Input {
  /** The direction held right now. Opposite keys cancel out. */
  move(): Vec2;
  /** The mouse position in the window. */
  pointer(): Vec2;
  /** The skill slot wanted this tick, if any. Call once per tick. */
  skill(): number | undefined;
  /** Whether the key for using objects was just pressed. Call once per tick. */
  interact(): boolean;
  /** Whether the key for returning to the town was just pressed. Call once per tick. */
  recall(): boolean;
  /** Drops any remembered click, for clicks that were meant for a menu. */
  forgetClick(): void;
}

/**
 * Clicking uses the selected skill. The number keys select one of `skillCount`, which is temporary
 * until there is a proper skill bar.
 */
export function createInput(skillCount: number, onSelect: (slot: number) => void): Input {
  const held = new Set<string>();
  const pressed = new Set<string>();
  let selected = 0;
  let buttonHeld = false;
  let clickTicks = 0;
  let pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  window.addEventListener('keydown', (event) => {
    // Leave shortcuts alone. macOS also never reports keyup for keys held with Cmd.
    if (event.metaKey || event.ctrlKey) return;
    held.add(event.code);
    if (!event.repeat) pressed.add(event.code);
    const slot = Number(/^Digit([1-9])$/.exec(event.code)?.[1] ?? 0) - 1;
    if (slot < 0 || slot >= skillCount || event.repeat) return;
    selected = slot;
    onSelect(slot);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  // The window misses keyup while unfocused, which would leave the player running.
  window.addEventListener('blur', () => {
    held.clear();
    buttonHeld = false;
  });
  window.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    buttonHeld = true;
    clickTicks = CLICK_MEMORY_TICKS;
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) buttonHeld = false;
  });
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
    skill() {
      const wanted = buttonHeld || clickTicks > 0;
      if (clickTicks > 0) clickTicks--;
      return wanted ? selected : undefined;
    },
    interact: () => pressed.delete(INTERACT_KEY),
    recall: () => pressed.delete(RECALL_KEY),
    forgetClick() {
      clickTicks = 0;
      pressed.clear();
    },
  };
}
