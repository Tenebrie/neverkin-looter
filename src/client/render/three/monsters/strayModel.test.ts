import { describe, expect, it } from 'vitest';
import { describeModel } from '../../../../../tests/support/monsterModel.ts';
import { createStray } from './strayModel.ts';

const { count, measure } = describeModel(
    createStray,
    { name: 'stray', color: 0xb6d84a, height: 1.45 },
    0.6,
);

describe('the Stray', () => {
    it('is low-poly, two meshes with one painted material', () => {
        const { triangles, meshes, materials } = count();
        expect(triangles).toBeLessThan(1400);
        expect([meshes, materials]).toEqual([2, 1]);
    });

    it('stands on its wheels, lies down on them when left alone, and rolls on them', () => {
        const standing = measure();
        const lying = measure(undefined, { seconds: 6 });
        const rolling = measure({ name: 'freewheel', progress: 0.3 });
        for (const { min } of [standing, lying, rolling]) {
            expect(min.y).toBeGreaterThan(-0.06);
            expect(min.y).toBeLessThan(0.06);
        }
        expect(lying.max.y).toBeLessThan(standing.max.y - 0.25);
        expect(rolling.max.y).toBeLessThan(standing.max.y - 0.25);
    });

    it('lies on the ground once it has fallen over', () => {
        const { min } = measure(undefined, { state: 'toppled', seconds: 1.5 });
        expect(min.y).toBeGreaterThan(-0.15);
        expect(min.y).toBeLessThan(0.1);
    });

    it('shoves with its front', () => {
        expect(measure({ name: 'shove', progress: 0.12 }).max.x).toBeGreaterThan(
            measure().max.x + 0.2,
        );
    });
});
