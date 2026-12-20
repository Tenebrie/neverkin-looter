import { SECONDS_PER_TICK } from '../sim/config.ts';

/** How much of a full bar the trail covers per second, for someone with `TYPICAL_HEALTH`. */
const SPEED = 0.35;
const TYPICAL_HEALTH = 100;

/**
 * Bars with more health drain slower, so that a hit on a boss can be seen, and one on a small monster
 * is over quickly. The square root keeps a boss's bar from falling far behind a group's damage.
 */
const getSpeed = (maxHealth: number) => SPEED * Math.sqrt(TYPICAL_HEALTH / maxHealth);

/** Colours of the part of a health bar that is changing. */
export const HEALTH_LOST = 0xffe3b0;
export const HEALTH_GAINED = 0x6dffa8;

/**
 * Follows everyone's health at a steady speed. Between the two is what was just lost or gained.
 * Health and trails are parts of full health, from 0 to 1.
 */
export function createHealthTrails() {
    let trails = new Map<number, number>();
    let lastTime = 0;
    return {
        /** Call once per frame with everyone there is. `time` is in ticks. */
        update(
            actors: readonly { id: number; health: number; maxHealth: number }[],
            time: number,
        ): void {
            const seconds = Math.max(0, time - lastTime) * SECONDS_PER_TICK;
            lastTime = time;
            trails = new Map(
                actors.map(({ id, health, maxHealth }) => {
                    const trail = trails.get(id) ?? health;
                    // Returning from the dead isn't healing.
                    if (trail === 0 || health === 0) return [id, health];
                    const step = seconds * getSpeed(maxHealth);
                    const change = Math.max(-step, Math.min(step, health - trail));
                    return [id, trail + change];
                }),
            );
        },
        of: (id: number): number | undefined => trails.get(id),
    };
}

/** What to draw: a solid part, and behind it a longer one in the colour of the change. */
export function layerHealth(health: number, trail: number) {
    return {
        solid: Math.min(health, trail),
        changing: Math.max(health, trail),
        color: trail > health ? HEALTH_LOST : HEALTH_GAINED,
    };
}
