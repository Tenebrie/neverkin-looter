import { describe, expect, it } from 'vitest';
import type { Area } from './area.ts';
import { touches } from './area.ts';

describe('a lane', () => {
    /** From (1, 1) straight up, 10 long and 2 wide. */
    const lane: Area = { position: { x: 1, y: 1 }, facing: Math.PI / 2, range: 10, width: 2 };

    it.each([
        ['in the middle', 1, 6, true],
        ['at its side', 2.4, 6, true],
        ['beside it', 2.6, 6, false],
        ['on its other side', -0.4, 6, true],
        ['at its far end', 1, 11.4, true],
        ['beyond it', 1, 11.6, false],
        ['at its near end', 1, 0.6, true],
        ['behind it', 1, 0.4, false],
        // 0.4 further each way is 0.57 from the corner.
        ['off its corner', 2.4, 11.4, false],
    ])('touches a round body %s or not', (_where, x, y, isTouched) => {
        expect(touches(lane, { x, y }, 0.5)).toBe(isTouched);
    });
});
