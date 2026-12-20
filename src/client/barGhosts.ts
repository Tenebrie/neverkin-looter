import { SECONDS_PER_TICK } from '../sim/config.ts';

/** How much of a full bar a ghost covers per second, on a bar of `TYPICAL_FULL`. */
const SPEED = 0.35;
const TYPICAL_FULL = 100;

/**
 * Bars that hold more drain slower, so that a hit on a boss can be seen, and one on a small monster is
 * over quickly. The square root keeps a boss's bar from falling far behind a group's damage.
 */
const getSpeed = (full: number) => SPEED * Math.sqrt(TYPICAL_FULL / full);

/** Colours of the part of a bar that is changing. */
export const BAR_LOST = 0xffe3b0;
export const BAR_GAINED = 0x6dffa8;

/** A bar of anything, such as health. `value` is a part of `full`, from 0 to 1. */
export interface Bar {
    id: number;
    value: number;
    full: number;
}

/**
 * The ghost of a bar follows its value at a steady speed. Between the two is what was just lost or
 * gained. Both are parts of a full bar, from 0 to 1.
 */
export function createBarGhosts() {
    let ghosts = new Map<number, number>();
    let lastTime = 0;
    return {
        /** Call once per frame with every bar there is. `time` is in ticks. */
        update(bars: readonly Bar[], time: number): void {
            const seconds = Math.max(0, time - lastTime) * SECONDS_PER_TICK;
            lastTime = time;
            ghosts = new Map(
                bars.map(({ id, value, full }) => {
                    const ghost = ghosts.get(id) ?? value;
                    // Coming back from empty, such as from the dead, isn't a gain.
                    if (ghost === 0 || value === 0) return [id, value];
                    const step = seconds * getSpeed(full);
                    const change = Math.max(-step, Math.min(step, value - ghost));
                    return [id, ghost + change];
                }),
            );
        },
        of: (id: number): number | undefined => ghosts.get(id),
    };
}

/** What to draw: a solid part, and behind it a longer one in the colour of the change. */
export function layerBar(value: number, ghost: number) {
    return {
        solid: Math.min(value, ghost),
        changing: Math.max(value, ghost),
        color: ghost > value ? BAR_LOST : BAR_GAINED,
    };
}
