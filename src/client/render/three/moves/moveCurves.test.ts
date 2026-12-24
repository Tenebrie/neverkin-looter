import { describe, expect, it } from 'vitest';
import { moveAhead, paceMove, sampleTrack } from './moveCurves.ts';

const LASTS = { windup: 0.1, recovery: 0.4 };
const TRACK = { ats: [-1, -0.4, 0, 0.2, 1], values: [0, -1, 2, 2.5, 0] };
const at = (progress: number) => sampleTrack(TRACK, progress, LASTS);

describe('a track', () => {
    it('is exactly what it says at each of its moments, and stays there outside of them', () => {
        TRACK.ats.forEach((moment, index) =>
            expect(at(moment)).toBeCloseTo(TRACK.values[index] ?? NaN, 9),
        );
        expect(at(-3)).toBe(0);
        expect(at(3)).toBe(0);
    });

    it('never goes past its moments on the way', () => {
        for (let progress = -1; progress <= 1; progress += 0.01) {
            expect(at(progress)).toBeGreaterThanOrEqual(-1 - 1e-9);
            expect(at(progress)).toBeLessThanOrEqual(2.5 + 1e-9);
        }
    });

    it('goes through the hit without changing its speed, though the halves take different times', () => {
        const tiny = 1e-5;
        const before = (at(0) - at(-tiny / LASTS.windup)) / tiny;
        const after = (at(tiny / LASTS.recovery) - at(0)) / tiny;
        expect(before).toBeGreaterThan(1);
        expect(after / before).toBeCloseTo(1, 2);
    });
});

it('moves parts of a body ahead of others, but all of them begin, hit and end together', () => {
    for (const by of [0.1, -0.09]) {
        for (const progress of [-1, 0, 1]) expect(moveAhead(progress, by)).toBeCloseTo(progress);
        expect(Math.sign(moveAhead(-0.5, by) + 0.5)).toBe(Math.sign(by));
        let last = -1;
        for (let progress = -0.99; progress <= 1; progress += 0.01) {
            expect(moveAhead(progress, by)).toBeGreaterThan(last);
            last = moveAhead(progress, by);
        }
    }
});

describe('the pace of a move', () => {
    const TIMES = { raise: 0.2, hold: 0.1, strike: 0.1, recover: 0.3 };
    const NATURAL = { windup: 0.4, recovery: 0.3 };
    const READY = -0.35;
    /** Where it is after so many seconds, when done at some speed. */
    const after = (seconds: number, times = TIMES, speed = 1) => {
        const lasts = { windup: 0.4 / speed, recovery: 0.3 / speed };
        const since = seconds / speed - lasts.windup;
        const progress = since / (since < 0 ? lasts.windup : lasts.recovery);
        return paceMove(progress, READY, times, lasts).at;
    };

    it('begins, hits and ends when it should, and only ever goes on', () => {
        for (const times of [TIMES, { ...TIMES, hold: 0 }, { ...TIMES, raise: 0, strike: 0 }]) {
            for (const progress of [-1, 0, 0.5, 1])
                expect(paceMove(progress, READY, times, NATURAL).at).toBeCloseTo(progress, 6);
            let last = -1;
            for (let progress = -1; progress <= 0; progress += 0.004) {
                const { at } = paceMove(progress, READY, times, NATURAL);
                expect(at).toBeGreaterThanOrEqual(last - 1e-9);
                last = at;
            }
        }
    });

    it('nearly stands still where it is ready, for as long as it holds', () => {
        expect(after(0.25)).toBeCloseTo(READY);
        const held = after(0.3) - after(0.2);
        expect(held).toBeGreaterThan(0.01);
        expect(held).toBeLessThan(0.13);
        expect(after(0.4) - after(0.3)).toBeGreaterThan(2 * held);
    });

    it('flows through where it is ready without a hold', () => {
        const flowing = { raise: 0.2, hold: 0, strike: 0.2, recover: 0.3 };
        const speeds = Array.from(
            { length: 38 },
            (_, index) =>
                (after((index + 2) / 100, flowing) - after((index + 1) / 100, flowing)) * 100,
        );
        // Never slower on the way than half of what it does on average, once it has begun.
        expect(Math.min(...speeds.slice(4))).toBeGreaterThan(0.5 / 0.4);
    });

    it('is a number also without any wind-up, or any time at all', () => {
        for (const lasts of [
            { windup: 0, recovery: 0.3 },
            { windup: 0, recovery: 0 },
        ])
            for (const progress of [-1, -0.5, 0, 0.4, 1]) {
                const paced = paceMove(progress, READY, TIMES, lasts);
                expect(paced.at).toBeGreaterThanOrEqual(-1);
                expect(paced.at).toBeLessThanOrEqual(1);
                expect(Number.isFinite(sampleTrack(TRACK, paced.at, paced.lasts))).toBe(true);
            }
    });

    it('is the same move at any attack speed', () => {
        for (const seconds of [0.05, 0.2, 0.33, 0.5])
            expect(after(seconds, TIMES, 3)).toBeCloseTo(after(seconds));
    });

    it('has the speed at the hit that it says', () => {
        const tiny = 1e-6;
        const { lasts } = paceMove(0, READY, TIMES, NATURAL);
        expect(-after(0.4 - tiny) / tiny).toBeCloseTo(1 / lasts.windup, 1);
    });
});
