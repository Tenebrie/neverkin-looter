import { expect, it } from 'vitest';
import type { SwungCloth } from './swungCloth.ts';
import { getClothPoint } from './swungCloth.ts';

const at = { position: { x: 3, y: -2 }, hand: [3.4, 1.1, -2] } as const;
const create = (turn: 1 | -1): SwungCloth => ({
    ...{ facing: 0, radius: 5, turn, lag: 0.08 },
    swing: { from: 1.2, past: 0.4, speed: 24 },
    pull: { after: 0.15, takes: 0.25 },
});
/** How far to the right of the aim a part of it is, in metres. */
const getAside = (cloth: SwungCloth, part: number, seconds: number) =>
    getClothPoint(cloth, at, part, seconds)[2] - at.position.y;
const getTipDistance = (cloth: SwungCloth, seconds: number) => {
    const [x, , z] = getClothPoint(cloth, at, 1, seconds);
    return Math.hypot(x - at.position.x, z - at.position.y);
};

it.each([1, -1] as const)('comes from one side and goes through the aim, turn %i', (turn) => {
    const cloth = create(turn);
    expect(getAside(cloth, 1, 0) * turn).toBeLessThan(-1);
    expect(getAside(cloth, 1, 0.2) * turn).toBeGreaterThan(0.5);
});

it('bends, as its tip comes after its middle', () => {
    const cloth = create(1);
    // The hand is past the aim while the tip is still on its way there.
    expect(getAside(cloth, 0.3, 0.1)).toBeGreaterThan(0);
    expect(getAside(cloth, 1, 0.1)).toBeLessThan(0);
});

it('stays in the hand, reaches its full length, and comes home', () => {
    const cloth = create(1);
    for (const seconds of [0, 0.1, 0.4]) {
        const root = getClothPoint(cloth, at, 0, seconds);
        for (const axis of [0, 1, 2] as const) expect(root[axis]).toBeCloseTo(at.hand[axis]);
    }
    expect(getTipDistance(cloth, 0.2)).toBeGreaterThan(4.7);
    expect(getTipDistance(cloth, 0.6)).toBeLessThan(1);
});
