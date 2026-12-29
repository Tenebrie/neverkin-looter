import { afterEach, describe, expect, it } from 'vitest';
import { tuning } from '../../../tuning.ts';
import { listStars } from './astralLook.ts';
import type { Lash } from './elementLook.ts';

const theme = { hot: 0, main: 0, deep: 0 };
const area = { theme, x: 0, y: 0, facing: 0, strength: 1 };
const swing = (isHeavy: boolean, radius = 3) =>
    ({ ...area, radius, arc: 2, way: 1, isHeavy }) as Lash;
const thrust = { ...area, radius: 4, way: 'ahead', isHeavy: false } as Lash;

afterEach(() => tuning.reset());

describe('the stars that an attack leaves', () => {
    it('are few, however large it is, and a few more in a heavy one', () => {
        for (const radius of [1, 3, 12]) {
            const [light, heavy] = [
                listStars(swing(false, radius)),
                listStars(swing(true, radius)),
            ];
            expect(light.stars.length).toBeGreaterThanOrEqual(3);
            expect(light.stars.length).toBeLessThanOrEqual(4);
            expect(light.branches).toEqual([]);
            expect(heavy.stars.length + heavy.branches.length).toBeLessThanOrEqual(7);
        }
    });

    it('come out where the weapon passes, one after another as it gets there', () => {
        for (const lash of [swing(false), swing(true), thrust]) {
            const { stars } = listStars(lash);
            for (const { at } of stars)
                expect(Math.hypot(at[0], at[2])).toBeLessThanOrEqual(lash.radius * 1.05);
            const delays = stars.map(({ delay }) => delay);
            expect(delays).toEqual(delays.toSorted((a, b) => a - b));
            expect(Math.max(...delays)).toBeLessThan(0.3);
        }
    });

    it('are as many as they are tuned to, also none', () => {
        tuning.set('astral.stars', 0);
        expect(listStars(swing(true))).toEqual({ stars: [], branches: [] });
        tuning.set('astral.stars', 2);
        expect(listStars(swing(false)).stars.length).toBeGreaterThanOrEqual(6);
    });
});
