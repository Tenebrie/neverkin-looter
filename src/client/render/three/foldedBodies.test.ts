import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { createFolding } from './foldedBodies.ts';

/** A body that faces `facing`, with a chest, a head on it and an arm that hangs from it. */
function build(facing = 0) {
    const [body, chest, head, arm] = [
        new THREE.Group(),
        new THREE.Group(),
        new THREE.Group(),
        new THREE.Group(),
    ];
    body.rotation.y = -facing;
    chest.position.y = 1;
    head.position.y = 0.5;
    arm.position.y = 0.4;
    body.add(chest.add(head, arm));
    chest.rotation.set(0.1, 0.2, 0.3);
    const joints = [chest, head, arm];
    const read = () => joints.map(({ quaternion }) => quaternion.toArray());
    /** Where a joint leans, in the world. */
    const getLean = (joint: THREE.Object3D) => {
        const { x, z } = new THREE.Vector3(0, 1, 0).applyQuaternion(
            joint.getWorldQuaternion(new THREE.Quaternion()),
        );
        return { x, z };
    };
    return {
        chest,
        head,
        arm,
        read,
        getLean,
        folding: createFolding({ chest, head, arms: [arm] }),
    };
}
const STEP = 1 / 60;

it('gives way from the blow whichever way it faces, with the head after the chest', () => {
    for (const facing of [0, 1, -2.5]) {
        const { chest, head, getLean, folding } = build(facing);
        chest.rotation.set(0, 0, 0);
        folding.bend({ x: 0, y: 1 }, STEP);
        const [ofChest, ofHead] = [getLean(chest), getLean(head)];
        expect(ofChest.z).toBeGreaterThan(0.3);
        expect(ofChest.x).toBeCloseTo(0);
        expect(ofHead.z).toBeLessThan(ofChest.z);
    }
});

it('leaves every joint as it was, though nothing else moves them', () => {
    const { folding, read } = build();
    const before = read();
    for (let frame = 0; frame < 200; frame++) {
        folding.undo();
        folding.bend(frame < 20 ? { x: 1, y: 0.4 } : undefined, STEP);
        if (frame === 10) expect(read()).not.toEqual(before);
    }
    folding.undo();
    expect(read()).toEqual(before);
    // It has come to rest, so there is nothing left to do.
    folding.bend(undefined, STEP);
    expect(read()).toEqual(before);
});
