import { describe, expect, it } from 'vitest';
import { describeModel } from '../../../../../tests/support/monsterModel.ts';
import type { PlainActorModel } from '../../renderer.ts';
import { createDoorbuster } from './doorbusterModel.ts';

const DOORBUSTER: PlainActorModel = { name: 'doorbuster', color: 0xe0d4c2, height: 1.65 };
const { count, measure } = describeModel(createDoorbuster, DOORBUSTER, 0.34);

describe('the Doorbuster', () => {
    it('is made of little, as a dozen of them come at once', () => {
        const { triangles, meshes, materials } = count();
        expect(triangles).toBeLessThan(700);
        expect([meshes, materials]).toEqual([1, 1]);
    });

    it('stands on its feet, about as tall as it says', () => {
        const { min, max } = measure();
        expect(Math.abs(min.y)).toBeLessThan(0.1);
        expect(max.y).toBeGreaterThan(DOORBUSTER.height * 0.85);
        expect(max.y).toBeLessThan(DOORBUSTER.height * 1.15);
    });
});
