import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { ClothSpec } from './cloth.ts';
import { createCloth } from './cloth.ts';
import { STRIPS } from './clothSurface.ts';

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
        const order = one.geometry.getIndex();
        return Array.from({ length: (order?.count ?? position.count) / 3 }, (_, face) => {
            const [a, b, c] = [0, 1, 2].map((corner) => {
                const index = face * 3 + corner;
                return new THREE.Vector3().fromBufferAttribute(
                    position,
                    order?.getX(index) ?? index,
                );
            });
            return new THREE.Triangle(a, b, c);
        });
    };
    // First those seen from outside, in strips, and then whole pieces seen from inside.
    const all = read(mesh);
    const outside = all.slice(0, (all.length * STRIPS) / (STRIPS + 1));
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

it('never slips into the hips of someone who runs, whichever way', () => {
    const skirt: ClothSpec = {
        ...{ from: 0, to: Math.PI * 2, columns: 12 },
        rows: [0.15, 0.05, -0.05, -0.2, -0.35].map((y) => {
            const wide = 0.16 + (0.15 - y) * 0.3;
            return { y, front: wide, back: wide, side: wide + 0.03 };
        }),
        paint: () => WHITE,
    };
    for (const way of [0, 1, 2, 3].map((quarter) => (quarter * Math.PI) / 2)) {
        const cloth = createCloth(skirt, new THREE.MeshBasicNodeMaterial());
        const { mesh } = cloth;
        let closest = Infinity;
        for (let frame = 0; frame < 60; frame++) {
            mesh.position.x += Math.cos(way) * 9 * FRAME;
            mesh.position.z += Math.sin(way) * 9 * FRAME;
            cloth.update(frame * FRAME, FRAME, []);
            const corners = mesh.geometry.getAttribute('position');
            for (let index = 0; index < corners.count; index++) {
                const [x, y, z] = [corners.getX(index), corners.getY(index), corners.getZ(index)];
                if (y > -0.1) closest = Math.min(closest, Math.hypot(x, z));
            }
        }
        expect(closest).toBeGreaterThan(0.125);
    }
});
