import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { ClothSpec } from './cloth.ts';
import { createCloth } from './cloth.ts';

const WHITE = new THREE.Color(0xffffff);
const FRAME = 1 / 60;

/** A plain skirt with a star on either half of a piece. */
const starry: ClothSpec = {
    ...{ from: 0, to: Math.PI * 2, columns: 12 },
    rows: [0, 0.2, 0.4, 0.6].map((down) => {
        const wide = 0.15 + down * 0.3;
        return { y: -down, front: wide, back: wide, side: wide };
    }),
    paint: () => WHITE,
    stars: [
        { column: 2, row: 1, across: 0.7, down: 0.3, size: 0.02, color: WHITE },
        // Its piece ends where the first one of its row begins.
        { column: 11, row: 2, across: 0.3, down: 0.7, size: 0.02, color: WHITE },
    ],
};

/** How far above the cloth each corner of its stars is, in metres, and whether all face as the outside does. */
function measureStars(mesh: THREE.Mesh) {
    const stars = mesh.children[0];
    if (!(stars instanceof THREE.Mesh)) throw new Error('No stars');
    const read = (one: THREE.Mesh) => {
        const position = one.geometry.getAttribute('position');
        return Array.from({ length: position.count / 3 }, (_, face) => {
            const [a, b, c] = [0, 1, 2].map((corner) =>
                new THREE.Vector3().fromBufferAttribute(position, face * 3 + corner),
            );
            return new THREE.Triangle(a, b, c);
        });
    };
    // Each piece is two faces seen from outside, and then the same two from inside.
    const outside = read(mesh).filter((_, face) => face % 4 < 2);
    const near = new THREE.Vector3();
    const stands = read(stars as THREE.Mesh).flatMap((star) =>
        [star.a, star.b, star.c].map((corner) => {
            const [under] = outside
                .map((face) => ({
                    face,
                    distance: face.closestPointToPoint(corner, near).distanceTo(corner),
                }))
                .toSorted((one, other) => one.distance - other.distance);
            if (!under) throw new Error('No cloth');
            const [up, out] = [star, under.face].map((one) => one.getNormal(new THREE.Vector3()));
            return { distance: under.distance, isAlong: up && out ? up.dot(out) > 0.99 : false };
        }),
    );
    return {
        distances: stands.map(({ distance }) => distance),
        isOutwards: stands.every(({ isAlong }) => isAlong),
    };
}

it('keeps stars right above the outside of a skirt that swings', () => {
    const cloth = createCloth(starry, new THREE.MeshBasicNodeMaterial());
    const { mesh } = cloth;
    for (let frame = 0; frame < 60; frame++) {
        mesh.position.x += frame < 30 ? 0.1 : 0;
        cloth.update(frame * FRAME, FRAME, []);
        const { distances, isOutwards } = measureStars(mesh);
        expect(isOutwards, `frame ${frame}`).toBe(true);
        expect(Math.min(...distances)).toBeGreaterThan(0.002);
        expect(Math.max(...distances)).toBeLessThan(0.0065);
    }
});

it('takes its stars along when it is taken off', () => {
    const cloth = createCloth(starry, new THREE.MeshBasicNodeMaterial());
    const { mesh } = cloth;
    const parent = new THREE.Group().add(mesh);
    let disposed = 0;
    for (const one of [mesh, ...mesh.children])
        (one as THREE.Mesh).geometry.addEventListener('dispose', () => disposed++);
    cloth.remove();
    expect(parent.children).toEqual([]);
    expect(disposed).toBe(2);
});
