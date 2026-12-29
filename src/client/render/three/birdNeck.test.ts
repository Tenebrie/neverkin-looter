import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { growNeck } from './birdNeck.ts';
import type { Plumage } from './birdPlumage.ts';
import { createUpright } from './loftShapes.ts';

// The feathers of a neck: whether they bend with it, cover it, and lie over whatever is worn below them.

const white = new THREE.Color(1, 1, 1);
const plumage = {
    ...{ pale: white, nape: white, main: white },
    face: { kind: 'capped' },
} as unknown as Plumage;
/** The skin comes first: ten sides of six corners for each of ten rings. */
const SKIN = 600;

interface Held {
    tilt?: number;
    turn?: number;
}

/** Every corner of a neck, in the space of the chest, with her head held like that over these clothes. */
function grow({ tilt = 0, turn = 0 }: Held, clothes: readonly THREE.BufferGeometry[] = []) {
    const [chest, head] = [new THREE.Group(), new THREE.Group()];
    chest.add(head);
    head.position.set(0.03, 0.895, 0);
    head.rotation.set(0, turn, tilt);
    const places = { chest, head, pelvis: chest, crest: head };
    growNeck(plumage, places, new THREE.Material())(clothes);
    const neck = chest.getObjectByName('neck') as THREE.Mesh;
    const points = neck.geometry.getAttribute('position');
    return Array.from({ length: points.count }, (_, index) =>
        new THREE.Vector3().fromBufferAttribute(points, index),
    );
}

/** How far each corner of her feathers is from the closest joint of the neck, with her head tilted so far. */
function measure(tilt: number): number[] {
    const all = grow({ tilt });
    // The skin says where the middle of each ring is.
    const joints = Array.from({ length: 10 }, (_, ring) => {
        const own = all.slice(ring * 60, ring * 60 + 60);
        return own.reduce((sum, one) => sum.add(one), new THREE.Vector3()).divideScalar(60);
    });
    return all.slice(SKIN).map((at) => Math.min(...joints.map((one) => one.distanceTo(at))));
}

const getMost = (tilt: number): number => {
    const still = measure(0);
    return Math.max(...measure(tilt).map((far, index) => far - still[index]!));
};

it.each([-0.8, -0.4, 0.4, 0.8])('keeps its feathers on it with the head tilted by %d', (tilt) => {
    expect(getMost(tilt)).toBeLessThan(0.012);
});

type Face = readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3];
const listFaces = (corners: readonly THREE.Vector3[]) =>
    Array.from({ length: corners.length / 3 }, (_, index) =>
        corners.slice(index * 3, index * 3 + 3),
    ).map((face) => face as unknown as Face);
const ray = new THREE.Ray();
const hit = new THREE.Vector3();
/** Whether any of these faces is between two points. */
function isBetween(faces: readonly Face[], from: THREE.Vector3, to: THREE.Vector3): boolean {
    ray.origin.copy(from);
    ray.direction.subVectors(to, from).normalize();
    const far = from.distanceTo(to);
    return faces.some(
        ([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(from) < far,
    );
}

describe('covers the neck with feathers', () => {
    const ways: Held[] = [0, 0.6, -0.6, 1.2, -1.2].flatMap((turn) =>
        [-0.5, 0, 0.5].map((tilt) => ({ turn, tilt })),
    );
    it.each(ways)('with the head turned by $turn and tilted by $tilt', (held) => {
        const corners = grow(held);
        const feathers = listFaces(corners.slice(SKIN));
        // Those of the highest ring are in the head.
        const skin = listFaces(corners.slice(0, SKIN - 60));
        const bare = skin.filter(([a, b, c]) => {
            const middle = a.clone().add(b).add(c).divideScalar(3);
            const out = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
            const away = middle.clone().sub(new THREE.Vector3(0, middle.y, 0));
            if (out.dot(away) < 0) out.negate();
            return !isBetween(feathers, middle.clone().addScaledVector(out, 0.15), middle);
        });
        expect(bare.length / skin.length).toBeLessThan(0.02);
    });
});

describe('lies over what is worn', () => {
    /** A coat with shoulders this wide, or a high collar. */
    const createCoat = (wide: number) =>
        createUpright(
            [
                [0.3, 0, 0.12, 0.1, wide],
                [0.5, 0, 0.11, 0.1, wide],
                [0.56, 0, 0.09, 0.09, 0.1],
            ],
            12,
            { start: 0, end: 0 },
        );
    const collar = createUpright(
        [
            [0.5, 0, 0.12, 0.12, 0.14],
            [0.63, 0, 0.13, 0.12, 0.13],
        ],
        12,
        { start: 0, end: 0 },
    );
    it.each([
        ['a slim coat', [createCoat(0.14)]],
        ['a wide coat', [createCoat(0.21)]],
        ['a coat with a collar', [createCoat(0.16), collar]],
    ])('such as %s', (_name, clothes) => {
        const position = clothes.map((one) => one.getAttribute('position'));
        const cloth = position.flatMap((points) =>
            listFaces(
                Array.from({ length: points.count }, (_, index) =>
                    new THREE.Vector3().fromBufferAttribute(points, index),
                ),
            ),
        );
        // From the middle of each feather's face outwards there is no cloth, except over its root.
        const feathers = listFaces(grow({}, clothes).slice(SKIN));
        const over = feathers.map(([a, b, c]) => a.clone().add(b).add(c).divideScalar(3));
        const under = over.filter((at) => {
            const out = new THREE.Vector3(at.x, 0, at.z).setLength(0.4).add(at);
            return isBetween(cloth, at, out);
        });
        expect(under.length / over.length).toBeLessThan(0.03);
        // It is a mantle, which reaches down over the breast.
        expect(Math.min(...over.filter(({ x }) => x > 0.05).map(({ y }) => y))).toBeLessThan(0.45);
    });
});

it('hangs down unevenly, rather than ending in a line', () => {
    const corners = grow({}).slice(SKIN);
    const sectors = Array.from({ length: 16 }, () => Infinity);
    for (const { x, y, z } of corners) {
        const sector = Math.floor((Math.atan2(z, x) / Math.PI / 2 + 1) * 16) % 16;
        sectors[sector] = Math.min(sectors[sector] ?? Infinity, y);
    }
    const steps = sectors.map((low, index) => Math.abs(low - (sectors.at(index - 1) ?? low)));
    expect(steps.filter((step) => step > 0.01).length).toBeGreaterThan(6);
});
