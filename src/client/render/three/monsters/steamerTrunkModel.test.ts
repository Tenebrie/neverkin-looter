import { describe, expect, it } from 'vitest';
import { describeModel } from '../../../../../tests/support/monsterModel.ts';
import { createSteamerTrunk } from './steamerTrunkModel.ts';

const MODEL = { name: 'steamerTrunk', color: 0xa8705f, height: 1.65 } as const;
const { count, measure } = describeModel(createSteamerTrunk, MODEL, 0.8);

describe('the Steamer Trunk', () => {
    it('is low-poly, two meshes with one painted material', () => {
        const { triangles, meshes, materials } = count();
        expect(triangles).toBeLessThan(1400);
        expect([meshes, materials]).toEqual([2, 1]);
    });

    it('is only luggage until something happens: shut, on the floor, and with nothing sticking out', () => {
        const { min, max } = measure(undefined, { seconds: 1 });
        expect(Math.abs(min.y)).toBeLessThan(0.03);
        expect(max.y).toBeLessThan(MODEL.height * 0.65);
        expect(max.x).toBeLessThan(0.6);
        expect(max.z).toBeLessThan(0.75);
    });

    it('opens, as tall as it says, and gets onto its flippers', () => {
        const awake = measure({ name: 'rear', progress: 0.95 }, { seconds: 1.5 });
        expect(Math.abs(awake.min.y)).toBeLessThan(0.05);
        expect(awake.max.y).toBeGreaterThan(MODEL.height * 0.85);
        expect(awake.max.y).toBeLessThan(MODEL.height * 1.15);
        expect(awake.max.z).toBeGreaterThan(0.75);
    });
});
