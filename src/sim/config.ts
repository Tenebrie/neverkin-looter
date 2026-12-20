/** Simulation steps per second. */
export const TICK_RATE = 60;

export const SECONDS_PER_TICK = 1 / TICK_RATE;

/** Content uses seconds and the simulation counts ticks. Anything timed lasts at least one. */
export function toTicks(seconds: number): number {
    return Math.max(1, Math.round(seconds * TICK_RATE));
}
