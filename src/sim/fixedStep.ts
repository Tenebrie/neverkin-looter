import { SECONDS_PER_TICK } from './config.ts';

/** After a long pause, such as a hidden tab, skip ahead instead of catching up on everything. */
const MAX_CATCH_UP_SECONDS = 0.25;

/**
 * Runs `tick` at the simulation rate however often it is called. The returned function takes the
 * time since the last call, and returns how far we are into the next tick, from 0 to 1.
 */
export function createFixedStep(tick: () => void): (elapsedSeconds: number) => number {
    let pending = 0;
    return (elapsedSeconds) => {
        pending = Math.min(pending + elapsedSeconds, MAX_CATCH_UP_SECONDS);
        while (pending >= SECONDS_PER_TICK) {
            pending -= SECONDS_PER_TICK;
            tick();
        }
        return pending / SECONDS_PER_TICK;
    };
}
