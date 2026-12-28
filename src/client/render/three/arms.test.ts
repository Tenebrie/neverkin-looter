import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { aimElbow, createArmMover } from './arms.ts';

const LENGTH = 0.3;
const createArm = (side: number) => ({
    shoulder: new THREE.Vector3(0, 0.5, side * 0.2),
    upper: new THREE.Object3D(),
    lower: new THREE.Object3D(),
});

describe.each([1, -1])('an arm on side %s', (side) => {
    const arm = createArm(side);
    const aim = (x: number, y: number, outwards: number) =>
        aimElbow(new THREE.Vector3(), new THREE.Vector3(x, y, side * outwards), side);

    it('has its elbow behind it as it hangs, and out of the body wherever it goes', () => {
        const hanging = aim(0.1, -1, 0.1);
        expect(hanging.x).toBeLessThan(-0.8);
        expect(hanging.z * side).toBeGreaterThan(0.1);
        expect(hanging.z * side).toBeLessThan(0.4);
        // Across the chest, behind the back and above the head.
        expect(aim(0.6, -0.2, -0.7).x).toBeGreaterThan(0.2);
        expect(aim(-0.5, -0.8, 0.2).z * side).toBeGreaterThan(0.4);
        expect(aim(0.1, 1, 0.1).z * side).toBeGreaterThan(0.6);
    });

    it('has its elbow out to the side with the hand behind the back, but not with it behind the head', () => {
        const tucked = aim(-0.45, -0.75, -0.3);
        expect(tucked.z * side).toBeGreaterThan(0.9);
        expect(tucked.x).toBeGreaterThan(0);
        expect(aim(-0.45, 0.75, -0.3).angleTo(tucked)).toBeGreaterThan(0.3);
    });

    it('ends in the hand, in one piece', () => {
        const move = createArmMover({ length: LENGTH, least: 0.2, most: 0.99 });
        const hand = new THREE.Vector3(0.3, 0.3, side * 0.1);
        move(arm, hand);
        const endOf = (part: THREE.Object3D, end: number) =>
            new THREE.Vector3(0, (end * LENGTH) / 2, 0)
                .applyQuaternion(part.quaternion)
                .add(part.position);
        expect(endOf(arm.upper, -1).distanceTo(arm.shoulder)).toBeCloseTo(0);
        expect(endOf(arm.upper, 1).distanceTo(endOf(arm.lower, -1))).toBeCloseTo(0);
        expect(endOf(arm.lower, 1).distanceTo(hand)).toBeCloseTo(0);
        expect(hand.x).toBeCloseTo(0.3);
    });

    it('never flips around itself as it swings past hanging straight down', () => {
        const move = createArmMover({ length: LENGTH, least: 0.2, most: 0.99 });
        const last = [new THREE.Quaternion(), new THREE.Quaternion()] as const;
        for (let x = -0.15; x <= 0.15; x += 0.005) {
            move(arm, new THREE.Vector3(x, -0.02, side * 0.21));
            if (x > -0.15) {
                expect(arm.upper.quaternion.angleTo(last[0])).toBeLessThan(0.2);
                expect(arm.lower.quaternion.angleTo(last[1])).toBeLessThan(0.2);
            }
            last[0].copy(arm.upper.quaternion);
            last[1].copy(arm.lower.quaternion);
        }
    });
});
