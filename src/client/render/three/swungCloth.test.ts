import { expect, it } from 'vitest';
import type { SwungCloth } from './swungCloth.ts';
import { getClothPoint } from './swungCloth.ts';

const at = { position: { x: 3, y: -2 }, hand: [3.4, 1.1, -2] } as const;
const create = (turn: 1 | -1): SwungCloth => ({
    ...{ facing: 0, radius: 5, turn, lag: 0.08 },
    swing: { from: 1.2, past: 0.4, speed: 34 },
    swung: 0.25,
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
    // Compared with a straight line from the hand, its tip is still far behind.
    const [x, , z] = getClothPoint(cloth, at, 1, 0.09);
    const [nearX, , nearZ] = getClothPoint(cloth, at, 0.4, 0.09);
    const [handX, , handZ] = getClothPoint(cloth, at, 0, 0.09);
    const angleOf = (dx: number, dz: number) => Math.atan2(dz, dx);
    expect(angleOf(x - handX, z - handZ)).toBeLessThan(
        angleOf(nearX - handX, nearZ - handZ) - 0.15,
    );
});

it('stays in the hand wherever that goes, while its tip keeps its full length', () => {
    const cloth = create(1);
    const away = { ...at, hand: [1, 0.6, 5] as const };
    for (const seconds of [0, 0.3, 0.6]) {
        for (const from of [at, away]) {
            const root = getClothPoint(cloth, from, 0, seconds);
            for (const axis of [0, 1, 2] as const) expect(root[axis]).toBeCloseTo(from.hand[axis]);
        }
        const [tip, usual] = [away, at].map((from) => getClothPoint(cloth, from, 1, seconds));
        for (const axis of [0, 1, 2] as const)
            expect(tip?.[axis]).toBeCloseTo(usual?.[axis] ?? NaN);
        if (seconds > 0) expect(getTipDistance(cloth, seconds)).toBeGreaterThan(4.7);
    }
});

it('comes down from above and in front, and ends where it is aimed', () => {
    const cloth = { ...create(1), over: 2, swing: { from: 0, past: 0, speed: 24 } };
    const [startX, startHeight] = getClothPoint(cloth, at, 1, 0);
    expect(startX).toBeLessThan(at.position.x);
    expect(startHeight).toBeGreaterThan(2);
    const [x, height] = getClothPoint(cloth, at, 1, 0.3);
    expect(x).toBeGreaterThan(at.position.x + 4.5);
    expect(height).toBeLessThan(1.5);
});

it('never jumps', () => {
    const cloth = create(1);
    const speeds = Array.from({ length: 60 }, (_, i) => getAside(cloth, 1, i / 120)).map(
        (aside, i, all) => aside - (all[i - 1] ?? aside),
    );
    for (const [i, speed] of speeds.entries())
        expect(Math.abs(speed - (speeds[i - 1] ?? 0))).toBeLessThan(0.45);
});
