import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { Leg, LegBend } from './legs.ts';
import { createTurning } from './turning.ts';
import { bendLeg, createFooting, reachWithLeg } from './legs.ts';

function createLeg(upper: number, lower: number): Leg {
    const [thigh, shin] = [new THREE.Group(), new THREE.Group()];
    thigh.add(shin);
    shin.position.y = -upper;
    return { thigh, shin, upper, lower };
}

it('bends a leg so that it ends where the foot is, with the knee ahead', () => {
    const leg = createLeg(0.46, 0.53);
    const bend: LegBend = { aside: 0, ahead: 0, knee: 0 };
    for (const [x, y, z] of [
        [0, -0.8, 0],
        [0.3, -0.7, 0.15],
        [-0.35, -0.6, -0.2],
    ] as const) {
        bendLeg(leg, reachWithLeg(leg, x, y, z, bend));
        leg.thigh.updateMatrixWorld(true);
        const foot = leg.shin.localToWorld(new THREE.Vector3(0, -leg.lower, 0));
        expect(foot.distanceTo(new THREE.Vector3(x, y, z))).toBeLessThan(1e-6);
        expect(bend.knee).toBeGreaterThan(0);
    }
    // Too far, or nowhere at all.
    for (const [x, y] of [
        [0, -5],
        [0, 0],
    ] as const) {
        reachWithLeg(leg, x, y, 0, bend);
        expect(Object.values(bend).every(Number.isFinite)).toBe(true);
    }
});

/** Of someone with four legs, whose front ones are far from the middle. */
const FOUR = [
    { x: 0.4, z: -0.15 },
    { x: 0.4, z: 0.15 },
    { x: -0.4, z: -0.15 },
    { x: -0.4, z: 0.15 },
];

describe('feet', () => {
    const spots = [
        { x: 0, z: -0.15 },
        { x: 0, z: 0.15 },
    ];
    const at = (x: number, turn = 0) => ({ x, z: 0, turn, size: 1 });

    it('stay where they are while the body shifts a little', () => {
        const footing = createFooting(spots);
        footing.update(at(0), 0.01);
        for (let x = 0; x < 0.1; x += 0.01) footing.update(at(x), 0.01);
        expect(footing.feet[0]?.x).toBeCloseTo(-0.1, 1);
        expect(footing.feet[0]?.lift).toBe(0);
    });

    it('step after a body that turns, one at a time, and end up under it', () => {
        const footing = createFooting(spots);
        footing.update(at(0), 0.01);
        let isEverStepping = false;
        for (let frame = 0; frame < 120; frame++) {
            footing.update(at(0, Math.PI / 2), 0.01);
            const inAir = footing.feet.filter(({ lift }) => lift > 0.03).length;
            isEverStepping ||= inAir > 0;
            expect(inAir).toBeLessThan(2);
        }
        expect(isEverStepping).toBe(true);
        footing.feet.forEach((foot, index) => {
            expect(foot.x).toBeCloseTo(spots[index]?.x ?? NaN);
            expect(foot.z).toBeCloseTo(spots[index]?.z ?? NaN);
        });
    });

    it('come along with a small turn as well, until they stand under the body', () => {
        const footing = createFooting(FOUR);
        const stand = { x: 0, z: 0, turn: 0, size: 1 };
        footing.update(stand, 1 / 60, FOUR);
        stand.turn = 0.2;
        footing.update(stand, 1 / 60, FOUR, { coming: 0.001 });
        for (let i = 0; i < 90; i++) footing.update(stand, 1 / 60, FOUR);
        for (const [index, { x, z }] of FOUR.entries()) {
            const foot = footing.feet[index];
            expect(Math.hypot((foot?.x ?? 9) - x, (foot?.z ?? 9) - z)).toBeLessThan(0.071);
            expect(foot?.lift).toBeLessThan(0.001);
        }
    });

    it.each([0.7, 1, -1.6, 3])('turn by %f with few steps, and never hop', (angle) => {
        const body = new THREE.Group();
        const turning = createTurning(body);
        const footing = createFooting(FOUR);
        const steps = FOUR.map(() => 0);
        let wasUp = FOUR.map(() => false);
        for (let frame = 0; frame < 240; frame++) {
            // The pointer never comes to rest at once.
            const reached = Math.min(1, frame / 12) + 0.04 * Math.exp(-frame / 40);
            if (frame > 0) body.rotation.y = angle * reached;
            const turn = turning.update(1 / 120, 17, true);
            footing.update({ x: 0, z: 0, turn, size: 1 }, 1 / 120, FOUR, {
                coming: turning.coming,
            });
            const isUp = footing.feet.map(({ lift }) => lift > 0.01);
            isUp.forEach(
                (is, index) => (steps[index] = (steps[index] ?? 0) + Number(is && !wasUp[index])),
            );
            wasUp = isUp;
            // Neither both front ones nor both hind ones, other than in passing from one to the other.
            const [a, b, c, d] = footing.feet.map(({ lift }) => lift > 0.045);
            expect([a && b, c && d]).toEqual([false, false]);
        }
        // Each comes along by as much as they go ahead of the body, and hardly more often.
        for (const count of steps)
            expect(count).toBeLessThanOrEqual(Math.ceil(Math.abs(angle) / 0.6) + 1);
        expect(wasUp).toEqual([false, false, false, false]);
    });

    it('get where a move wants them in quick steps, without ever sliding', () => {
        const footing = createFooting(spots);
        footing.update(at(0), 0.01);
        const target = { x: 0.35, z: 0.15 };
        let last = footing.feet.map((foot) => ({ ...foot }));
        let time = 0;
        for (; time < 0.4; time += 0.01) {
            // As a move gets there: little by little.
            const part = Math.min(1, time / 0.15);
            const targets = [
                { x: -0.22 * part, z: -0.15 },
                { x: target.x * part, z: target.z },
            ];
            footing.update(at(0), 0.01, targets);
            for (const [index, { x, lift }] of footing.feet.entries()) {
                if (lift === 0 && last[index]?.lift === 0) expect(x).toBeCloseTo(last[index].x);
            }
            expect(footing.feet.filter(({ lift }) => lift > 0.03).length).toBeLessThan(2);
            last = footing.feet.map((foot) => ({ ...foot }));
        }
        expect(footing.feet[1]?.x).toBeCloseTo(target.x, 1);
        expect(footing.feet[0]?.x).toBeCloseTo(-0.22, 1);
    });

    it('follow without a step while they are in the air', () => {
        const footing = createFooting(spots);
        footing.update(at(0), 0.01);
        const targets = spots.map(({ z }) => ({ x: 0.3, z, isLoose: true }));
        for (let frame = 0; frame < 40; frame++) footing.update(at(0), 0.01, targets);
        for (const { x, lift } of footing.feet) {
            expect(x).toBeCloseTo(0.3, 2);
            expect(lift).toBe(0);
        }
    });

    it('come along at once when the body is put somewhere else', () => {
        const footing = createFooting(spots);
        footing.update(at(0), 0.01);
        footing.update(at(500), 0.01);
        expect(footing.feet[1]).toMatchObject({ x: 0, z: 0.15, lift: 0 });
    });
});
