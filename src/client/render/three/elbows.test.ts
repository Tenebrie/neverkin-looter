import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { aimElbow } from './elbows.ts';

it.each([1, -1])('points back until the hand reaches across the body, on side %s', (side) => {
    const arm = {
        shoulder: new THREE.Vector3(0, 0.5, side * 0.2),
        bend: new THREE.Vector3(-0.75, -0.35, side * 0.5).normalize(),
    };
    const aim = (across: number) =>
        aimElbow(new THREE.Vector3(), arm, new THREE.Vector3(0.3, 0.3, -side * across));
    expect(aim(-0.3).distanceTo(arm.bend)).toBeCloseTo(0);
    let last = aim(-0.3).x;
    for (let across = -0.3; across <= 0.4; across += 0.01) {
        const { x } = aim(across);
        expect(x).toBeGreaterThanOrEqual(last - 1e-9);
        expect(x - last).toBeLessThan(0.2);
        last = x;
    }
    expect(last).toBeGreaterThan(0.7);
});
