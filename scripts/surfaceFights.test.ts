import { describe, expect, it } from 'vitest';
import type { PaintedMesh } from './surfaceFights.ts';
import { findSurfaceFights } from './surfaceFights.ts';

type Vector = [number, number, number];
const GREY: Vector = [0.5, 0.5, 0.5];
const RED: Vector = [0.8, 0.2, 0.2];

/** A box around a point, with its faces outward. */
function createBox([x, y, z]: Vector, [width, height, depth]: Vector, color: Vector): PaintedMesh {
    const positions: number[] = [];
    for (const axis of [0, 1, 2])
        for (const side of [-1, 1]) {
            const corner = (u: number, v: number) => {
                const at = [0, 0, 0];
                at[axis] = side;
                at[(axis + 1) % 3] = u * side;
                at[(axis + 2) % 3] = v;
                const [ax = 0, ay = 0, az = 0] = at;
                return [x + (ax * width) / 2, y + (ay * height) / 2, z + (az * depth) / 2];
            };
            const [a, b, c, d] = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
            positions.push(...[a, b, c, a, c, d].flatMap((one) => one ?? []));
        }
    return { positions, colors: Array.from({ length: 12 }, () => color).flat() };
}
const join = (...parts: PaintedMesh[]): PaintedMesh => ({
    positions: parts.flatMap(({ positions }) => Array.from(positions)),
    colors: parts.flatMap(({ colors }) => Array.from(colors)),
});
const base = createBox([0, 0.5, 0], [1, 1, 1], GREY);
/** A lid on the box that ends so far above it. */
const createLid = (above: number, color = RED) =>
    createBox([0, 0.95 + above, 0], [0.5, 0.1, 0.5], color);

describe('surfaces that flicker', () => {
    it('are a lid that ends where its box does, and where', () => {
        const [fight, ...others] = findSurfaceFights(join(base, createLid(0)));
        expect(others).toEqual([]);
        expect(fight?.area).toBeCloseTo(0.25);
        expect(fight?.at[1]).toBeCloseTo(1);
    });

    it('are none if one is clearly in front, or both look the same', () => {
        expect(findSurfaceFights(join(base, createLid(0.01)))).toEqual([]);
        expect(findSurfaceFights(join(base, createLid(0, GREY)))).toEqual([]);
    });

    it('are none where nobody sees them: inside something, facing down, or back to back', () => {
        const cover = createBox([0, 1, 0], [2, 1, 2], GREY);
        expect(findSurfaceFights(join(base, createLid(0), cover))).toEqual([]);
        const under = createBox([0, 0.05, 0], [0.5, 0.1, 0.5], RED);
        expect(findSurfaceFights(join(base, under))).toEqual([]);
        const onTop = createBox([0, 1.05, 0], [0.5, 0.1, 0.5], RED);
        expect(findSurfaceFights(join(base, onTop))).toEqual([]);
    });
});
