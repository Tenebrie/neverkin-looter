import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { followTurning } from './turningWeight.ts';

/** Turns a body by so many radians per second for a while, and then has it stand. Returns what each frame says. */
function turn(speed: number, perSecond = 60) {
    const body = new THREE.Group();
    const follow = followTurning(body);
    return Array.from({ length: 4 * perSecond }, (_, frame) => {
        if (frame > 0 && frame <= perSecond) body.rotation.y += speed / perSecond;
        return { ...follow(1 / perSecond) };
    });
}

describe('a heavy body that turns', () => {
    it('has its head ahead and its legs behind, whichever way it goes', () => {
        for (const way of [1, -1]) {
            const now = turn(2.8 * way)[50]!;
            expect(now.lead * way).toBeGreaterThan(0.3);
            expect(now.legs * way).toBeLessThan(-0.3);
            expect(now.drag * way).toBeGreaterThan(2);
        }
    });

    it('swings on what hangs loose as it stops, and then is as before', () => {
        const all = turn(2.8);
        expect(Math.min(...all.slice(60).map(({ drag }) => drag))).toBeLessThan(-0.3);
        const { lead, legs, drag } = all.at(-1)!;
        for (const left of [lead, legs, drag]) expect(Math.abs(left)).toBeLessThan(0.02);
    });

    it('looks about the same at any frame rate', () => {
        const [slow, fast] = [turn(2.8, 30)[25]!, turn(2.8, 240)[200]!];
        expect(slow.lead).toBeCloseTo(fast.lead, 1);
        expect(slow.legs).toBeCloseTo(fast.legs, 1);
        expect(slow.drag).toBeCloseTo(fast.drag, 0);
    });

    it('takes no notice of being put somewhere else', () => {
        const body = new THREE.Group();
        const follow = followTurning(body);
        follow(1 / 60);
        body.rotation.y = 3;
        expect({ ...follow(1 / 60) }).toEqual({ lead: 0, legs: 0, drag: 0 });
    });
});
