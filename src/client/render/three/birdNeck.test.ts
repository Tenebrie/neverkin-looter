import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { growNeck } from './birdNeck.ts';
import type { Plumage } from './birdPlumage.ts';

const white = new THREE.Color(1, 1, 1);
const plumage = { pale: white, nape: white, face: { kind: 'capped' } } as unknown as Plumage;

/** How far each corner of her feathers is from the closest joint of the neck, with her head tilted so far. */
function measure(tilt: number): number[] {
    const [chest, head] = [new THREE.Group(), new THREE.Group()];
    chest.add(head);
    head.position.set(0.03, 0.895, 0);
    head.rotation.z = tilt;
    const places = { chest, head, pelvis: chest, crest: head };
    growNeck(plumage, places, new THREE.Material())();
    const neck = chest.getObjectByName('neck') as THREE.Mesh;
    const points = neck.geometry.getAttribute('position');
    const all = Array.from({ length: points.count }, (_, index) =>
        new THREE.Vector3().fromBufferAttribute(points, index),
    );
    // The skin comes first: ten sides of six corners for each of ten rings, which say where the middle of each is.
    const joints = Array.from({ length: 10 }, (_, ring) => {
        const own = all.slice(ring * 60, ring * 60 + 60);
        return own.reduce((sum, one) => sum.add(one), new THREE.Vector3()).divideScalar(60);
    });
    return all.slice(600).map((at) => Math.min(...joints.map((one) => one.distanceTo(at))));
}

const getMost = (tilt: number): number => {
    const still = measure(0);
    return Math.max(...measure(tilt).map((far, index) => far - still[index]!));
};

it.each([-0.8, -0.4, 0.4, 0.8])('keeps its feathers on it with the head tilted by %d', (tilt) => {
    expect(getMost(tilt)).toBeLessThan(0.012);
});
