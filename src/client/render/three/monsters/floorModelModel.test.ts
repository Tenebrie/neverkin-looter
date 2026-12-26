import { describe, expect, it } from 'vitest';
import { describeModel } from '../../../../../tests/support/monsterModel.ts';
import { createFloorModel } from './floorModelModel.ts';

const HEIGHT = 1.35;
const { count, measure } = describeModel(
    createFloorModel,
    { name: 'floorModel', color: 0xd08462, height: HEIGHT },
    0.95,
);

describe('the Floor Model', () => {
    it('is low-poly, two meshes with one painted material', () => {
        const { triangles, meshes, materials } = count();
        expect(triangles).toBeLessThan(1400);
        expect([meshes, materials]).toEqual([2, 1]);
    });

    it('stands on its legs, about as tall as it says, with its bed inside', () => {
        const { min, max } = measure();
        expect(Math.abs(min.y)).toBeLessThan(0.06);
        expect(max.y).toBeGreaterThan(HEIGHT * 0.85);
        expect(max.y).toBeLessThan(HEIGHT * 1.15);
        expect(max.x).toBeLessThan(1);
    });

    it('rears up, and comes down about as far as it hits', () => {
        const standing = measure();
        const reared = measure({ name: 'unfold', progress: -0.2 });
        expect(reared.max.y).toBeGreaterThan(standing.max.y + 0.3);
        const out = measure({ name: 'unfold', progress: 0.3 });
        expect(out.max.x).toBeGreaterThan(3.6);
        expect(out.max.x).toBeLessThan(4.8);
        expect(out.min.y).toBeGreaterThan(-0.15);
        expect(measure({ name: 'unfold', progress: 1 }).max.x).toBeLessThan(1);
    });
});
