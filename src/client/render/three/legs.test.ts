import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { Leg, LegBend } from './legs.ts';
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

    it('come along at once when the body is put somewhere else', () => {
        const footing = createFooting(spots);
        footing.update(at(0), 0.01);
        footing.update(at(500), 0.01);
        expect(footing.feet[1]).toMatchObject({ x: 0, z: 0.15, lift: 0 });
    });
});
