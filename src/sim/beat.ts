import { TICK_RATE } from './config.ts';

// The beat that fights to music go by. It is the world's own time, so that the server, every client and the music itself
// count the same without telling each other.

const BEATS_PER_MINUTE = 120;
export const BEATS_IN_BAR = 4;
export const TICKS_PER_BEAT = (TICK_RATE * 60) / BEATS_PER_MINUTE;
/** In seconds. */
export const BEAT = TICKS_PER_BEAT / TICK_RATE;

/** How many beats have passed at a time in ticks, with the part of the current one. */
export const getBeat = (tick: number): number => tick / TICKS_PER_BEAT;

/** The first time after `tick`, in ticks, at which a group of so many beats begins. Never now, so that a loop can wait for it. */
export function findNextBeat(tick: number, group = 1): number {
    const length = group * TICKS_PER_BEAT;
    return (Math.floor(tick / length) + 1) * length;
}
