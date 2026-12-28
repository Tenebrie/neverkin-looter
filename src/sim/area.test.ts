import { describe, expect, it } from 'vitest';
import type { Area, SkillArea } from './area.ts';
import { growArea, touches } from './area.ts';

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

describe('an area that grows', () => {
    const swing: SkillArea = { range: 3, arc: 1.5, widens: 1 };
    const thrust: SkillArea = { range: 4, width: 1.5, widens: 1 / 3 };
    const wide: SkillArea = { range: 3, arc: 5, widens: 1 };
    const circle: SkillArea = { range: 3, arc: Math.PI * 2, widens: 1 };
    const cone: SkillArea = { range: 7, arc: 0.5 };
    const getGround = ({ range, arc, width }: SkillArea) =>
        width === undefined ? (range * range * arc) / 2 : range * width;

    it.each([
        ['a swing', swing],
        ['a thrust', thrust],
        ['a swing that gets all the way around', wide],
        ['a circle', circle],
        ['a cone that only gets longer', cone],
    ])('covers exactly as much more ground as it should: %s', (_what, area) => {
        for (const ground of [0.5, 1, 1.5, 2, 4])
            expect(getGround(growArea(area, ground)) / getGround(area)).toBeCloseTo(ground, 9);
        expect(getGround(growArea(area, 0))).toBeCloseTo(0, 9);
    });

    it('stays exactly as it is without more ground', () => {
        for (const area of [swing, thrust, wide, circle, cone])
            expect(growArea(area, 1)).toEqual(area);
    });

    it('gets as much wider as longer for a swing', () => {
        const { range, arc = 0 } = growArea(swing, 8);
        expect(range).toBeCloseTo(6, 9);
        expect(arc).toBeCloseTo(3, 9);
    });

    it('gets a third as much wider as longer for a thrust', () => {
        const { range, width = 0 } = growArea(thrust, 2);
        const [longer, wider] = [range / 4 - 1, width / 1.5 - 1];
        expect(longer).toBeGreaterThan(0.6);
        expect(wider / longer).toBeCloseTo(1 / 3, 9);
    });

    it('never gets wider than a full circle, and longer instead', () => {
        const { range, arc = 0 } = growArea(wide, 4);
        expect(arc).toBe(Math.PI * 2);
        expect(range).toBeCloseTo(3 * Math.sqrt((4 * 5) / (Math.PI * 2)), 9);
        expect(growArea(circle, 4)).toEqual({ ...circle, range: 6 });
    });

    it('stays as it is along a line', () => {
        const line: SkillArea = { range: 9, arc: 0.1 };
        const lane: SkillArea = { range: 8, width: 2 };
        expect([growArea(line, 3), growArea(lane, 3)]).toEqual([line, lane]);
    });
});
