import { describe, expect, it } from 'vitest';
import type { Crack } from './crackPaths.ts';
import { breakGround, STONES } from './crackPaths.ts';
import { createCrossingFinder } from './pavingJoints.ts';

const SEEDS = Array.from({ length: 40 }, (_, index) => index * 0.47);
const RADII = [1.2, 2.5, 6];
const everyGround = RADII.flatMap((radius) =>
    SEEDS.map((seed) => ({ radius, ...breakGround(radius, seed, 1) })),
);

type Spot = Crack['points'][number];
const listPieces = ({ points }: Crack) =>
    points.slice(1).map((to, index) => [points[index] ?? to, to] as const);
const getWidth = ({ left, right }: Spot) => left + right;
/** Whether two pieces cross, rather than only touch. */
const isCrossing = ([a, b]: readonly [Spot, Spot], [c, d]: readonly [Spot, Spot]) => {
    const getSide = (from: Spot, to: Spot, { x, y }: Spot) =>
        (to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x);
    const [one, other] = [getSide(a, b, c) * getSide(a, b, d), getSide(c, d, a) * getSide(c, d, b)];
    return one < -1e-9 && other < -1e-9;
};

describe('broken ground', () => {
    it('is the same for the same seed, and another for each one', () => {
        expect(breakGround(2.5, 3, 1)).toEqual(breakGround(2.5, 3, 1));
        const first = SEEDS.map((seed) => breakGround(2.5, seed, 1).cracks[0]?.points[1]?.x);
        expect(new Set(first).size).toBe(SEEDS.length);
    });

    it('stays within its radius', () => {
        for (const { radius, cracks, stones } of everyGround)
            for (const { x, y } of [...cracks.flatMap(({ points }) => points), ...stones])
                expect(Math.hypot(x, y)).toBeLessThan(radius * 1.1);
    });

    it('has cracks that never cross, so that they enclose nothing', () => {
        for (const { cracks } of everyGround) {
            const pieces = cracks.flatMap(listPieces);
            const crossings = pieces.filter((piece, index) =>
                pieces.slice(index + 1).some((other) => isCrossing(piece, other)),
            );
            expect(crossings).toEqual([]);
        }
    });

    it('has cracks that get thinner to their tips', () => {
        for (const { cracks } of everyGround)
            for (const { points } of cracks) {
                const [start, tip] = [points[0], points.at(-1)];
                if (!start || !tip) throw new Error('A crack without points');
                expect(getWidth(tip)).toBeLessThan(0.005);
                expect(getWidth(start)).toBeGreaterThanOrEqual(getWidth(tip));
            }
    });

    it('breaks more of a larger circle, with cracks that are no wider', () => {
        const getMean = (values: readonly number[]) =>
            values.reduce((sum, value) => sum + value, 0) / values.length;
        const [small, , large] = RADII.map((radius) => {
            const grounds = everyGround.filter((one) => one.radius === radius);
            const widths = grounds.map(({ cracks }) =>
                Math.max(...cracks.flatMap(({ points }) => points.map(getWidth))),
            );
            return {
                long: getMean(
                    grounds.map(({ cracks }) =>
                        cracks
                            .flatMap(listPieces)
                            .reduce((sum, [a, b]) => sum + Math.hypot(b.x - a.x, b.y - a.y), 0),
                    ),
                ),
                width: getMean(widths),
            };
        });
        if (!small || !large) throw new Error('Nothing measured');
        expect(large.long).toBeGreaterThan(small.long * 4);
        expect(large.width / small.width).toBeLessThan(1.15);
    });

    it('is level again at the tips of its cracks', () => {
        for (const { cracks, facets } of everyGround) {
            const tips = new Set(
                cracks.map(({ points }) => JSON.stringify(points.at(-1), ['x', 'y'])),
            );
            const atTips = facets
                .flatMap(({ corners }) => corners)
                .filter((corner) => tips.has(JSON.stringify(corner, ['x', 'y'])));
            expect(atTips.length).toBeGreaterThan(0);
            expect(atTips.every(({ part }) => part === 0)).toBe(true);
        }
    });

    it('never has more stones than there is room for', () => {
        for (const { stones, blocks } of everyGround) {
            expect(stones.length).toBeLessThanOrEqual(STONES);
            expect(blocks.length).toBeGreaterThan(4);
        }
    });

    it('goes along the joints of the paving here and there', () => {
        const paving = { width: 2, depth: 2, colors: [0, 0], stagger: 0 } as const;
        const findCrossing = createCrossingFinder(paving);
        const isJoint = (value: number) => Math.abs(value - Math.round(value / 2) * 2) < 0.02;
        const countAlong = (crossings?: typeof findCrossing) =>
            SEEDS.flatMap((seed) =>
                breakGround(2.5, seed, 1, crossings).cracks.flatMap(listPieces),
            ).filter(
                ([from, to]) =>
                    (isJoint(from.x) && isJoint(to.x)) || (isJoint(from.y) && isJoint(to.y)),
            ).length;
        expect(countAlong(findCrossing)).toBeGreaterThan(SEEDS.length);
        // By chance, as some pieces are tiny.
        expect(countAlong()).toBeLessThan(SEEDS.length / 2);
    });

    it('is only a few hairlines with no force', () => {
        for (const seed of SEEDS) {
            const { cracks, facets, blocks, stones } = breakGround(2.5, seed, 0);
            expect([facets, blocks, stones]).toEqual([[], [], []]);
            expect(cracks.length).toBeGreaterThan(2);
            expect(cracks.every(({ depth }) => depth === 0)).toBe(true);
        }
    });

    it('breaks more and more with each step of force', () => {
        const measured = [0, 0.25, 0.5, 0.75, 1, 1.35].map((force) => {
            const grounds = SEEDS.map((seed) => breakGround(2.5, seed, force));
            const sum = (count: (ground: (typeof grounds)[number]) => number) =>
                grounds.reduce((all, ground) => all + count(ground), 0);
            return {
                open: sum(({ cracks }) =>
                    Math.max(...cracks.flatMap(({ points }) => points.map(getWidth))),
                ),
                stones: sum(({ stones }) => stones.length),
                blocks: sum(({ blocks }) => blocks.length),
            };
        });
        for (const part of ['open', 'stones', 'blocks'] as const) {
            const values = measured.map((one) => one[part]);
            expect(values).toEqual(values.toSorted((a, b) => a - b));
            expect(values.at(-2)).toBeGreaterThan(values[2] ?? 0);
        }
    });
});
