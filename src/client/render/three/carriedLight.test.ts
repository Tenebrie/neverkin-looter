import { describe, expect, it } from 'vitest';
import { createCarriedLight } from './carriedLight.ts';
import type { PlacedLight } from './lightPool.ts';

const own = { color: 0x8080ff, intensity: 12, range: 9 };
const lantern = { color: 0xffc080, intensity: 120, range: 18 };
const STEP = 1 / 60;

/** Someone who runs, stops and turns, and has the lantern lit for a while. Returns their light in every frame. */
function follow(isLit: (frame: number) => boolean, frames = 300): PlacedLight[] {
    const shine = createCarriedLight();
    let x = 0;
    return Array.from({ length: frames }, (_, frame) => {
        if (frame < 120) x += 6 * STEP;
        const bearer = { x, z: 0, facing: Math.min(1, frame / 60), height: 2 };
        const light = shine(own, isLit(frame) ? lantern : undefined, bearer, STEP);
        if (!light) throw new Error('Nothing shines');
        return light;
    });
}

describe('a light that someone carries', () => {
    it('comes and goes without a jump in how bright it is, how far it reaches or where it is', () => {
        const lights = follow((frame) => frame > 40 && frame < 150);
        const [first, last] = [lights[0], lights.at(-1)];
        expect(first).toMatchObject(own);
        expect(last).toMatchObject(own);
        expect(lights[140]?.range).toBeCloseTo(lantern.range, 0);
        for (const [index, light] of lights.slice(1).entries()) {
            const before = lights[index]!;
            expect(Math.abs(light.intensity - before.intensity)).toBeLessThan(6);
            expect(Math.abs(light.range - before.range)).toBeLessThan(0.5);
            const moved = Math.hypot(light.x - before.x, light.z - before.z);
            expect(moved).toBeLessThan(6 * STEP + 0.04);
            expect(Math.abs(light.height - before.height)).toBeLessThan(0.1);
        }
    });

    it('never flickers while it is there', () => {
        const lights = follow(() => true);
        expect(new Set(lights.map(({ intensity }) => intensity))).toEqual(new Set([120]));
    });

    it('shines on by itself for those without a light, and is gone afterwards', () => {
        const shine = createCarriedLight();
        const bearer = { x: 0, z: 0, facing: 0, height: 2 };
        expect(shine(undefined, undefined, bearer, STEP)).toBeUndefined();
        for (let frame = 0; frame < 200; frame++) shine(undefined, lantern, bearer, STEP);
        expect(shine(undefined, lantern, bearer, STEP)?.intensity).toBeCloseTo(120);
        for (let frame = 0; frame < 200; frame++) shine(undefined, undefined, bearer, STEP);
        expect(shine(undefined, undefined, bearer, STEP)).toBeUndefined();
    });
});
