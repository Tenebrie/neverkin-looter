import { describe, expect, it } from 'vitest';
import { describeModel } from '../../../../../tests/support/monsterModel.ts';
import type { PlainActorModel } from '../../renderer.ts';
import { createDiva } from './divaModel.ts';

const DIVA: PlainActorModel = { name: 'fountainDiva', color: 0xff5cae, height: 5 };
const { count, measure } = describeModel(createDiva, DIVA, 1.3);

describe('the Fountain Diva', () => {
    it('is within the budget of a boss, with one painted material', () => {
        const { triangles, meshes, materials } = count();
        expect(triangles).toBeLessThan(4500);
        expect([meshes, materials]).toEqual([2, 1]);
    });

    it('stands on the hands of her gown, about as tall as it says', () => {
        const { min, max } = measure();
        expect(Math.abs(min.y)).toBeLessThan(0.2);
        expect(max.y).toBeGreaterThan(DIVA.height * 0.9);
        expect(max.y).toBeLessThan(DIVA.height * 1.15);
    });

    it('opens her gown before it comes down, at the end of a verse and of a dance', () => {
        const width = (name: 'conduct' | 'dance', progress: number) => {
            const { min, max } = measure({ name, progress }, { seconds: 2 });
            return max.x - min.x;
        };
        expect(width('conduct', 0.89)).toBeGreaterThan(width('conduct', 0.4) + 0.6);
        expect(width('dance', 0.95)).toBeGreaterThan(width('dance', 0.4) + 0.6);
    });
});
