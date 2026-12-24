/**
 * Curves through the moments of a move. They pass every moment at a continuous speed, and never go past
 * it and back, so no hand swings further than its move says.
 */

/** How long the two halves of a move take, in seconds: up to the hit, and from it. */
export interface Lasts {
    windup: number;
    recovery: number;
}

/** One number through a move. There is always a moment at -1, at 0 and at 1. */
export interface Track {
    ats: readonly number[];
    values: readonly number[];
}

/** The speed at a moment, from the average ones before and after it, and how long those parts take. */
function getSpeedAt(before: number, after: number, untilIt: number, fromIt: number): number {
    // Where it turns back, it stands still for a moment.
    if (before * after <= 0) return 0;
    const [first, second] = [2 * fromIt + untilIt, fromIt + 2 * untilIt];
    return (first + second) / (first / before + second / after);
}

/**
 * Where a track is at `progress`. The halves of a move take different times, so `lasts` says what a smooth
 * speed is as it hits.
 */
export function sampleTrack({ ats, values }: Track, progress: number, lasts: Lasts): number {
    const last = ats.length - 1;
    let index = 0;
    while (index < last - 1 && progress > (ats[index + 1] ?? 1)) index++;
    /** How long a part takes, and how fast it goes on average. */
    const getSeconds = (part: number) => {
        const [from = 0, to = 1] = [ats[part], ats[part + 1]];
        return (to - from) * Math.max(1e-4, from < 0 ? lasts.windup : lasts.recovery);
    };
    const getSpeed = (part: number, seconds: number) =>
        ((values[part + 1] ?? 0) - (values[part] ?? 0)) / seconds;
    const seconds = getSeconds(index);
    const speed = getSpeed(index, seconds);
    let [start, end] = [0, speed];
    if (index > 0) {
        const before = getSeconds(index - 1);
        start = getSpeedAt(getSpeed(index - 1, before), speed, before, seconds);
    }
    if (index < last - 1) {
        const after = getSeconds(index + 1);
        end = getSpeedAt(speed, getSpeed(index + 1, after), seconds, after);
    }
    const [from = 0, to = 1] = [ats[index], ats[index + 1]];
    const part = Math.min(1, Math.max(0, (progress - from) / (to - from)));
    const left = 1 - part;
    const value = values[index] ?? 0;
    return (
        value * left * left * (1 + 2 * part) +
        (values[index + 1] ?? 0) * part * part * (3 - 2 * part) +
        seconds * part * left * (start * left - end * part)
    );
}

/**
 * How much earlier or later a part of the body is than the hand, as a part of the wind-up: positive goes
 * ahead of it. Everything still meets as it hits. What goes ahead slows down there, and what trails
 * catches up, which is what makes a strike snap.
 */
export const moveAhead = (progress: number, by: number): number =>
    progress + by * 4 * -progress * (1 - Math.abs(progress));
