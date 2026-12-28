import { expect, it } from 'vitest';
import { createBlurKernel, listGlowSizes } from './computedGlow.ts';

it('halves the picture for each size, as three.js does, and never to nothing', () => {
    expect(listGlowSizes(1111, 733)).toEqual([
        { width: 555, height: 366 },
        { width: 277, height: 183 },
        { width: 138, height: 91 },
        { width: 69, height: 45 },
        { width: 34, height: 22 },
    ]);
    expect(listGlowSizes(9, 1).at(-1)).toEqual({ width: 1, height: 1 });
});

it.each([6, 10, 14, 18, 22])('reads a blur over %i pixels as if each were read alone', (reach) => {
    const sigma = reach / 3;
    const { middle, sides } = createBlurKernel(reach);
    const weights = Array.from({ length: reach + 1 }, () => 0);
    weights[0] = middle;
    // Between two pixels, filtering takes as much of each as it is close to that.
    for (const { at, weight } of sides) {
        const near = Math.floor(at);
        weights[near] = (weights[near] ?? 0) + weight * (near + 1 - at);
        weights[near + 1] = (weights[near + 1] ?? 0) + weight * (at - near);
    }
    for (let index = 0; index < reach; index++)
        expect(weights[index]).toBeCloseTo(
            (0.39894 * Math.exp((-0.5 * index ** 2) / sigma ** 2)) / sigma,
            10,
        );
    expect(weights[reach]).toBeCloseTo(0, 10);
    // It neither adds light nor takes any, but for what lies further out.
    const all = weights.reduce((sum, weight) => sum + weight, 0) * 2 - middle;
    expect(all).toBeGreaterThan(0.99);
    expect(all).toBeLessThan(1.001);
});
