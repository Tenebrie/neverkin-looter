import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { Foot } from './kickingFeet.ts';
import { findKickingFeet } from './kickingFeet.ts';

/** A leg of 1 m that hangs down from here, or points straight ahead. */
const createFoot = (x: number, z: number, isKicking = false): Foot => {
    const joint = new THREE.Object3D();
    joint.position.set(x, 1, z);
    if (isKicking) joint.rotation.z = Math.PI / 2;
    return { joint, down: 1 };
};
const round = (feet: readonly THREE.Vector3[]) =>
    feet.map(({ x, y, z }) => [x, y, z].map((value) => Math.round(value * 100) / 100 + 0));

it('finds both hind hooves that are kicked out, and not those that she stands on', () => {
    const standing = [createFoot(-0.5, -0.2), createFoot(-0.5, 0.2)];
    const kicking = [createFoot(0.5, -0.2, true), createFoot(0.5, 0.2, true)];
    expect(round(findKickingFeet([...standing, ...kicking], 0))).toEqual([
        [1.5, 1, -0.2],
        [1.5, 1, 0.2],
    ]);
});

it('finds one foot of someone who stands on the other', () => {
    const feet = [createFoot(0, -0.1), createFoot(0, 0.1, true)];
    expect(round(findKickingFeet(feet, 0))).toEqual([[1, 1, 0.1]]);
});

it('goes by where the kick goes, wherever the body is and however it is turned', () => {
    const body = new THREE.Group();
    body.position.set(10, 0, 5);
    body.rotation.y = -Math.PI / 2;
    const feet = [createFoot(0, 0), createFoot(0, 0.1, true)];
    for (const { joint } of feet) body.add(joint);
    expect(round(findKickingFeet(feet, Math.PI / 2))).toEqual([[9.9, 1, 6]]);
});

it('finds none on someone without legs', () => {
    expect(findKickingFeet([], 0)).toEqual([]);
});
