import { describe, expect, it } from 'vitest';
import { moveAhead, sampleTrack } from './moveCurves.ts';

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
