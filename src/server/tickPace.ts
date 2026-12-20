import { TICK_RATE } from '../sim/config.ts';

/** A server this far behind is overloaded. Catching up fully would only keep it that way. */
const MAX_BEHIND_TICKS = TICK_RATE;

/** Tells the server when to run ticks. After a delay they are made up for, one by one. */
export function createPace() {
    let due = 0;
    return {
        /** Ticks waiting to be run. */
        get due() {
            return Math.floor(due);
        },
        /** Call as time passes. Returns how many ticks have to be skipped for good. */
        pass(seconds: number): number {
            due += seconds * TICK_RATE;
            const skipped = Math.max(0, Math.floor(due) - MAX_BEHIND_TICKS);
            due -= skipped;
            return skipped;
        },
        /** Whether to run a tick now. Call right before doing so. */
        take(): boolean {
            if (due < 1) return false;
            due--;
            return true;
        },
    };
}
