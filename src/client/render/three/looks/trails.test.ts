import { describe, expect, it } from 'vitest';
import type { Flying } from './elementLook.ts';
import { getTrail } from './elementLook.ts';

const flying: Flying = {
    ...{ at: [0, 1, 0], yaw: 0, pitch: 0, length: 1, thick: 0.1, shown: 1 },
    flown: 5,
};
/** `beyond` is how far it was seen past the place where it ended. */
const end = (seconds: number, beyond = 0) =>
    getTrail({ ...flying, ended: { seconds, flown: flying.flown - beyond } }, 2, 0.5);

describe('a trail', () => {
    it('is as long as what it follows has flown, up to its full length', () => {
        expect(getTrail(flying, 2)).toMatchObject({ head: 0, tail: -2, left: 1 });
        expect(getTrail({ ...flying, flown: 0.5 }, 2)).toMatchObject({ tail: -0.5 });
    });

    it('runs out into the place where that ended, without a jump at the start', () => {
        expect(end(0)).toMatchObject({ head: 0, tail: -2, left: 1 });
        const tails = [0, 0.1, 0.2, 0.3, 0.4, 0.49].map((seconds) => end(seconds)?.tail ?? 0);
        expect(tails).toEqual([...tails].sort((a, b) => a - b));
        expect(tails.at(-1)).toBeCloseTo(0, 1);
        expect(end(0.5)).toBeUndefined();
    });

    it('draws back if it was seen further on, and never past its own tail', () => {
        expect(end(0, 1)?.head).toBeCloseTo(0);
        expect(end(0, 1)?.tail).toBe(-2);
        expect(end(0.4, 1)?.head).toBeCloseTo(-1);
        expect(end(0.49, 1)?.tail).toBeCloseTo(-1, 1);
        expect(end(0.4, 4)?.head).toBeCloseTo(-2);
    });
});
