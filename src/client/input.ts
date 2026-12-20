import type { Vec2 } from '../sim/world.ts';
import { INTERACT, RECALL, SLOTS } from './bindings.ts';

const MOVE_KEYS: Readonly<Record<string, Vec2>> = {
    KeyW: { x: 0, y: -1 },
    KeyA: { x: -1, y: 0 },
    KeyS: { x: 0, y: 1 },
    KeyD: { x: 1, y: 0 },
};

/** How many ticks a press is remembered, so pressing just before a skill can start still counts. */
const MEMORY_TICKS = 18;

export interface Input {
    /** The direction held right now. Opposite keys cancel out. */
    move(): Vec2;
    /** The mouse position in the window. */
    pointer(): Vec2;
    /**
     * The skill slot wanted this tick, if any. Of several, the one pressed last that is ready. So a
     * held attack goes on by itself after another skill. Call once per tick.
     */
    skill(isReady: (slot: number) => boolean): number | undefined;
    /** Call when a slot's skill has started, so that one press never starts it twice. */
    used(slot: number): void;
    /** Whether the key for using objects was just pressed. Call once per tick. */
    interact(): boolean;
    /** Whether the key for returning to the town was just pressed. Call once per tick. */
    recall(): boolean;
    /** Drops anything remembered, for presses that were meant for a menu. */
    forget(): void;
}

export function createInput(): Input {
    /** Keys and buttons, by `Binding.code`. */
    const held = new Set<string>();
    const pressed = new Set<string>();
    /** Slots by when they were last pressed, the latest first. */
    let recent: { slot: number; ticksLeft: number }[] = [];
    let pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

    const press = (code: string) => {
        held.add(code);
        pressed.add(code);
        const slot = SLOTS.findIndex((binding) => binding.code === code);
        if (slot < 0) return;
        recent = [
            { slot, ticksLeft: MEMORY_TICKS },
            ...recent.filter((other) => other.slot !== slot),
        ];
    };

    window.addEventListener('keydown', (event) => {
        // Leave shortcuts alone. macOS also never reports keyup for keys held with Cmd.
        if (event.metaKey || event.ctrlKey || event.repeat) return;
        press(event.code);
    });
    window.addEventListener('keyup', (event) => held.delete(event.code));
    // The window misses keyup while unfocused, which would leave the player running.
    window.addEventListener('blur', () => held.clear());
    window.addEventListener('pointerdown', (event) => press(`Mouse${event.button}`));
    window.addEventListener('pointerup', (event) => held.delete(`Mouse${event.button}`));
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
        skill(isReady) {
            const wanted = recent.find(
                ({ slot, ticksLeft }) =>
                    (ticksLeft > 0 || held.has(SLOTS[slot]?.code ?? '')) && isReady(slot),
            );
            for (const press of recent) press.ticksLeft--;
            return wanted?.slot;
        },
        used(slot) {
            for (const press of recent) if (press.slot === slot) press.ticksLeft = 0;
        },
        interact: () => pressed.delete(INTERACT.code),
        recall: () => pressed.delete(RECALL.code),
        forget() {
            recent = [];
            pressed.clear();
        },
    };
}
