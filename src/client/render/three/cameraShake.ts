/** Up to here, shocks add up as they are, as those of an ordinary fight do. */
const CALM = 0.45;
/** Towards here they add ever less, so that a crowd that falls at once shakes no more than something big. */
const CROWDED = 0.7;
/** How much of it is gone after a second. */
const FADE = 1.7;

/**
 * How shaken the camera is after another shock, from 0 to 1. A shock on its own always counts in full, however
 * strong. The picture moves by the square of this.
 */
export function addShock(shaken: number, amount: number): number {
    const full = shaken + amount;
    const free = Math.max(CALM, shaken, amount);
    if (full <= free) return Math.min(1, full);
    const room = Math.max(0, CROWDED - free);
    return Math.min(1, free + room * (1 - Math.exp((free - full) / (CROWDED - CALM))));
}

export const calmDown = (shaken: number, seconds: number): number =>
    Math.max(0, shaken - seconds * FADE);
