import type { MoveTimes } from './moveTimes.ts';

/**
 * Curves through the moments of a move. They pass every moment at a continuous speed, and never go past
 * it and back, so no hand swings further than its move says.
 */

/** How long the two halves of a move take, in seconds: up to the hit, and from it. */
export interface Lasts {
    windup: number;
    recovery: number;
}

/**
 * How fast a move still goes while it holds, compared to the parts around it, and how far at most. A hold
 * shorter than `least`, as a share of the wind-up, slows it down less, and without one it flows through.
 */
const HOLD = { speed: 0.25, most: 0.12, least: 0.1 };
/** How much faster than on average a strike is as it hits. */
const SNAP = 1.7;
/**
 * The least of a wind-up that goes into drawing back and into the strike, as shares of it. A move without a
 * raise still has to get there: it goes straight on from whatever came before.
 */
const LEAST = { raise: 0.3, strike: 0.1 };
/** Shorter than this, a part would have no speed. */
const SHORTEST = 1e-3;

/** From one number to another within some seconds, with these speeds at the start and the end. */
function goFrom(from: number, to: number, startSpeed: number, endSpeed: number, seconds: number) {
    return (now: number): number => {
        const part = Math.min(1, Math.max(0, now / seconds));
        const left = 1 - part;
        return (
            from * left * left * (1 + 2 * part) +
            to * part * part * (3 - 2 * part) +
            seconds * part * left * (startSpeed * left - endSpeed * part)
        );
    };
}

/**
 * Where a move is among its moments, when `progress` of its time has passed: quickly up to where it is
 * `ready`, slowly through that, and faster and faster into the hit. `lasts` is how long its halves would
 * take at the speed of the hit, for `sampleTrack`.
 */
export function paceMove(
    progress: number,
    ready: number,
    times: MoveTimes,
    lasts: Lasts,
): { at: number; lasts: Lasts } {
    // Some skills take effect at once.
    const windup = Math.max(SHORTEST, lasts.windup);
    const whole = Math.max(SHORTEST, times.raise + times.hold + times.strike);
    const wanted = [
        Math.max(times.raise, LEAST.raise * whole),
        times.hold,
        Math.max(times.strike, LEAST.strike * whole),
    ];
    const scale = windup / wanted.reduce((sum, seconds) => sum + seconds, 0);
    const [raise = 0, hold = 0, strike = 0] = wanted.map((seconds) =>
        Math.max(SHORTEST * scale, seconds * scale),
    );
    const [raising, striking] = [(1 + ready) / raise, -ready / strike];
    const slowest = HOLD.speed * Math.min(raising, striking);
    const flowing = Math.min(getSpeedAt(raising, striking, raise, strike), 2 * striking);
    const stillness = Math.min(1, times.hold / whole / HOLD.least);
    const slow = Math.min(flowing + (slowest - flowing) * stillness, HOLD.most / hold);
    const aside = (slow * hold) / 2;
    const hitSpeed = (SNAP * -(ready + aside)) / strike;
    const atHit = { windup: 1 / hitSpeed, recovery: lasts.recovery };
    if (progress >= 0) return { at: progress, lasts: atHit };
    const now = (progress + 1) * windup;
    const toReady = ready - aside;
    const at =
        now < raise
            ? goFrom(-1, toReady, (1 + toReady) / raise, slow, raise)(now)
            : now < raise + hold
              ? toReady + slow * (now - raise)
              : goFrom(ready + aside, 0, slow, hitSpeed, strike)(now - raise - hold);
    return { at: Math.min(0, at), lasts: atHit };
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
 * speed is as it hits. For every track of everyone in every frame, so nothing is made along the way.
 */
export function sampleTrack({ ats, values }: Track, progress: number, lasts: Lasts): number {
    const last = ats.length - 1;
    let index = 0;
    while (index < last - 1 && progress > (ats[index + 1] ?? 1)) index++;
    /** How long a part takes, and how fast it goes on average. */
    const getSeconds = (part: number) => {
        const from = ats[part] ?? 0;
        const to = ats[part + 1] ?? 1;
        return (to - from) * Math.max(1e-4, from < 0 ? lasts.windup : lasts.recovery);
    };
    const getSpeed = (part: number, seconds: number) =>
        ((values[part + 1] ?? 0) - (values[part] ?? 0)) / seconds;
    const seconds = getSeconds(index);
    const speed = getSpeed(index, seconds);
    let start = 0;
    let end = speed;
    if (index > 0) {
        const before = getSeconds(index - 1);
        start = getSpeedAt(getSpeed(index - 1, before), speed, before, seconds);
    }
    if (index < last - 1) {
        const after = getSeconds(index + 1);
        end = getSpeedAt(speed, getSpeed(index + 1, after), seconds, after);
    }
    const from = ats[index] ?? 0;
    const to = ats[index + 1] ?? 1;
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
