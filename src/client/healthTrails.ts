import { SECONDS_PER_TICK } from '../sim/config.ts';

/** How much of a full bar the trail covers per second. */
const SPEED = 0.35;

/** Colours of the part of a health bar that is changing. */
export const HEALTH_LOST = 0xffe3b0;
export const HEALTH_GAINED = 0x6dffa8;

/**
 * Follows everyone's health at a steady speed. Between the two is what was just lost or gained.
 * All values are parts of full health, from 0 to 1.
 */
export function createHealthTrails() {
    let trails = new Map<number, number>();
    let lastTime = 0;
    return {
        /** Call once per frame with everyone there is. `time` is in ticks. */
        update(actors: readonly { id: number; health: number }[], time: number): void {
            const step = Math.max(0, time - lastTime) * SECONDS_PER_TICK * SPEED;
            lastTime = time;
            trails = new Map(
                actors.map(({ id, health }) => {
                    const trail = trails.get(id) ?? health;
                    // Returning from the dead isn't healing.
                    if (trail === 0 || health === 0) return [id, health];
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
