import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { createStepping } from './steppingFeet.ts';

const SPOTS = [
    { x: 0, z: 0.1, offset: 0 },
    { x: 0, z: -0.1, offset: 0.5 },
];
const PACE = { stride: 1, carries: 0.6, lift: 0.1 };
const STEP = 1 / 60;

/** Walks for a while, turning as it goes, and gives where each foot is in the world, and how high, in every frame. */
function walk(
    seconds: number,
    {
        speed,
        turning = 0,
        stopsAt = seconds,
    }: { speed: number | ((time: number) => number); turning?: number; stopsAt?: number },
) {
    const body = new THREE.Group();
    const { feet, update } = createStepping(body, SPOTS, PACE);
    const frames: { x: number; z: number; lift: number }[][] = [];
    for (let time = 0; time < seconds; time += STEP) {
        const fast = typeof speed === 'number' ? speed : speed(time);
        if (time < stopsAt) body.position.x += fast * STEP;
        body.rotation.y += turning * STEP;
        update(STEP, 1);
        const [cos, sin] = [Math.cos(body.rotation.y), Math.sin(body.rotation.y)];
        frames.push(
            feet.map(({ x, z, lift }) => ({
                x: body.position.x + x * cos + z * sin,
                z: body.position.z + z * cos - x * sin,
                lift,
            })),
        );
    }
    return { body, frames };
}

describe('feet that step', () => {
    it.each([{ speed: 3 }, { speed: -2 }, { speed: 3, turning: 3 }])(
        'never slide on the ground: %o',
        (how) => {
            const { frames } = walk(3, how);
            let steps = 0;
            for (const [index, feet] of frames.entries())
                for (const [foot, { x, z, lift }] of feet.entries()) {
                    const before = frames[index - 1]?.[foot];
                    if (!before || index < 60) continue;
                    if (lift >= 0.02 && before.lift < 0.02) steps++;
                    if (lift < 0.002 && before.lift < 0.002)
                        expect(Math.hypot(x - before.x, z - before.z)).toBeLessThan(0.02);
                }
            expect(steps).toBeGreaterThan(6);
        },
    );

    it('come down in time when their owner is slowed in the middle of a step', () => {
        for (let part = 0; part < 12; part++) {
            const slowed = 1 + part / 24;
            const { frames } = walk(4, { speed: (time) => (time < slowed ? 3 : 0.35) });
            const inAir = SPOTS.map(() => 0);
            for (const feet of frames)
                for (const [foot, { lift }] of feet.entries()) {
                    inAir[foot] = lift < 0.01 ? 0 : inAir[foot]! + STEP;
                    expect(inAir[foot]).toBeLessThan(0.55);
                }
        }
    });

    it('step back to where they belong once nobody walks any more', () => {
        const { body, frames } = walk(3, { speed: 3, stopsAt: 1.3 });
        for (const [index, { x, z, lift }] of frames.at(-1)!.entries()) {
            expect(Math.hypot(x - body.position.x, z - SPOTS[index]!.z)).toBeLessThan(0.13);
            expect(lift).toBeLessThan(0.01);
        }
    });
});
