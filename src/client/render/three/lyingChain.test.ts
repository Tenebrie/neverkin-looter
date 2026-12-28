import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { createLyingChain } from './lyingChain.ts';

const STEP = 1 / 60;
const LINK = { long: 0.25, half: 0.1 };
const create = () =>
    createLyingChain({ root: { back: 0.05, up: 0.2 }, links: [LINK, LINK, LINK], above: 0.02 });
const WANTED = [0.4, 0.3, 0.2];
/** A straight slope of cloth behind someone, `slant` out for every metre down. */
const createSlope = (slant: number, z = 0) =>
    Array.from({ length: 15 }, (_, index) => {
        const down = 0.08 + index * 0.05;
        return new THREE.Vector3(-0.05 - down * slant, 0.2 - down, z);
    });

it('hangs as it is wanted while nothing is under it', () => {
    expect(create()(WANTED, [], STEP)).toEqual(WANTED);
    // Nor does it lie on what is in front, or far to the side.
    expect(create()(WANTED, createSlope(-1), STEP)).toEqual(WANTED);
    expect(create()(WANTED, createSlope(2, 0.4), STEP)).toEqual(WANTED);
});

it('lies over whatever would come through it', () => {
    const slope = createSlope(1);
    let { back, up } = { back: 0.05, up: 0.2 };
    for (const angle of create()(WANTED, slope, STEP)) {
        back += Math.sin(angle) * LINK.long;
        up -= Math.cos(angle) * LINK.long;
        // Behind the slope at that height.
        expect(back).toBeGreaterThan(0.05 + (0.2 - up));
        expect(angle).toBeLessThan(1.3);
    }
});

it('follows clothes that rise, and sinks back softly when they fall', () => {
    const lie = create();
    lie(WANTED, [], STEP);
    for (let frame = 0; frame < 6; frame++) lie(WANTED, createSlope(1), STEP);
    const [raised = 0] = lie(WANTED, createSlope(1), STEP);
    expect(raised).toBeGreaterThan(0.75);
    const [next = 0] = lie(WANTED, [], STEP);
    expect(raised - next).toBeLessThan(0.15);
    for (let frame = 0; frame < 60; frame++) lie(WANTED, [], STEP);
    expect(lie(WANTED, [], STEP)[0]).toBeCloseTo(0.4);
});
