import { describe, expect, it } from 'vitest';
import { describeModel } from '../../../../../tests/support/monsterModel.ts';
import { createVendling } from './vendlingModel.ts';

const HEIGHT = 1.5;
const { count, measure } = describeModel(
    createVendling,
    { name: 'vendling', color: 0xc9beaa, height: HEIGHT },
    0.5,
);

describe('the Vendling', () => {
    it('is low-poly, two meshes with one painted material', () => {
        const { triangles, meshes, materials } = count();
        expect(triangles).toBeLessThan(1400);
        expect([meshes, materials]).toEqual([2, 1]);
    });

    it('stands on its pegs, about as tall as it says with its hat', () => {
        const { min, max } = measure();
        expect(Math.abs(min.y)).toBeLessThan(0.06);
        expect(max.y).toBeGreaterThan(HEIGHT * 0.85);
        expect(max.y).toBeLessThan(HEIGHT * 1.15);
    });

    it('hops as the tin drops', () => {
        expect(measure({ name: 'vend', progress: 0.01 }).max.y).toBeGreaterThan(
            measure().max.y + 0.05,
        );
    });
});
