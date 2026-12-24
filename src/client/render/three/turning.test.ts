import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { createTurning } from './turning.ts';

const STEP = 1 / 120;

/** Someone who faces ahead, and what they are like for some seconds after they are turned this far. */
function turn(angle: number, isStanding = true, seconds = 1) {
    const body = new THREE.Group();
    const turning = createTurning(body);
    turning.update(STEP, 17, isStanding);
    body.rotation.y = angle;
    const frames = [];
    for (let time = 0; time < seconds; time += STEP) {
        const hips = turning.update(STEP, 17, isStanding);
        const chest = hips + turning.twist;
        frames.push({ hips, chest, head: chest + turning.look, isTurning: turning.isTurning });
    }
    return frames;
}

it.each([0.12, -0.12, 0.33])('leaves the hips where they are for a small turn of %f', (angle) => {
    const { hips, chest, head, isTurning } = turn(angle).at(-1) ?? {};
    expect(hips).toBeCloseTo(0);
    expect(isTurning).toBe(false);
    // Each part does more of it than the one below.
    expect((chest ?? 0) / angle).toBeCloseTo(0.6, 1);
    expect((head ?? 0) / angle).toBeCloseTo(1, 1);
});

it('turns the head first and the hips last, until all of them are there', () => {
    const frames = turn(1);
    for (const { hips, chest, head } of frames.slice(0, 30)) {
        expect(head).toBeGreaterThanOrEqual(chest);
        expect(chest).toBeGreaterThanOrEqual(hips);
    }
    const last = frames.at(-1);
    expect(last?.isTurning).toBe(false);
    for (const part of [last?.hips, last?.chest, last?.head]) expect(part).toBeCloseTo(1, 1);
});

it('never turns the head further than a neck does, or some parts the other way round', () => {
    for (const angle of [3, -3, Math.PI])
        for (const { hips, chest, head } of turn(angle)) {
            expect(Math.abs(chest - hips)).toBeLessThan(0.91);
            expect(Math.abs(head - chest)).toBeLessThan(0.91);
        }
});

it('has all of someone who walks or fights follow, however small the turn', () => {
    const { hips, chest } = turn(0.12, false).at(-1) ?? {};
    expect(hips).toBeCloseTo(0.12, 2);
    expect(chest).toBeCloseTo(0.12, 2);
});
