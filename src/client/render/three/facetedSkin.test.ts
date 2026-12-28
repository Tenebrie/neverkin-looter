import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { Spot } from './facetedSkin.ts';
import { createSkin, layOnSkin } from './facetedSkin.ts';

const skin = createSkin(
    [
        [0, 0, 0.1, 0.12, 0.09],
        [0.1, 0.01, 0.14, 0.13, 0.12],
        [0.2, 0, 0.07, 0.08, 0.06],
    ],
    8,
);
const INK = new THREE.Color(0x112233);

/** The faces of a shape. */
const read = (shape: THREE.BufferGeometry) => {
    const position = shape.getAttribute('position');
    return Array.from({ length: position.count / 3 }, (_, face) => {
        const [a, b, c] = [0, 1, 2].map((index) =>
            new THREE.Vector3().fromBufferAttribute(position, face * 3 + index),
        );
        return new THREE.Triangle(a, b, c);
    });
};
const near = new THREE.Vector3();
const measureTo = (faces: readonly THREE.Triangle[], at: THREE.Vector3) =>
    Math.min(...faces.map((face) => face.closestPointToPoint(at, near).distanceTo(at)));

it('finds spots exactly on the surface that is drawn, all the way around', () => {
    const faces = read(skin.createShape());
    for (let around = -4; around < 4; around += 0.37)
        for (const y of [0, 0.03, 0.1, 0.17, 0.2])
            expect(measureTo(faces, skin.find([around, y]).at)).toBeLessThan(1e-6);
});

it('lays a marking right above the surface, facing out, as large as its outline', () => {
    const outline: readonly Spot[] = [
        [-0.5, 0.03],
        [0.9, 0.05],
        [0.8, 0.16],
        // It may be hollow.
        [0.2, 0.09],
        [-0.4, 0.17],
    ];
    const surface = read(skin.createShape());
    const faces = read(layOnSkin(skin, outline, 0.003, INK));
    const middle = new THREE.Vector3(0, 0.1, 0);
    for (const face of faces) {
        const at = face.getMidpoint(new THREE.Vector3());
        expect(measureTo(surface, at)).toBeGreaterThan(0.0015);
        expect(measureTo(surface, at)).toBeLessThan(0.0031);
        expect(face.getNormal(new THREE.Vector3()).dot(at.clone().sub(middle))).toBeGreaterThan(0);
    }
    const reaches = (spot: Spot) => measureTo(faces, skin.find(spot).at) < 0.0035;
    expect(reaches([0, 0.06])).toBe(true);
    expect(reaches([0.7, 0.13])).toBe(true);
    expect(reaches([0.2, 0.13])).toBe(false);
    expect(reaches([1.2, 0.1])).toBe(false);
});
