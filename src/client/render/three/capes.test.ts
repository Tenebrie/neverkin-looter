import type * as THREE from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { expect, it } from 'vitest';
import type { GarmentName } from '../renderer.ts';
import { createActorModel } from './actorModels.ts';
import { reachAt, USUAL } from './fitGarment.ts';
import { GARMENT_NAMES, getGarment } from './garments/allGarments.ts';

// Whether garments leave room for wings and a long neck, by saying what of them is a cape.

/** From here up it is behind the shoulders, and from here up around the neck. */
const FROM = { shoulders: 0.3, neck: 0.575 };
/** How thick clothes may be on a back, and how far behind the middle of a neck they may reach, in metres. */
const MOST = { onBack: 0.075, atNeck: 0.06 };

const listCorners = (shape: THREE.BufferGeometry) => {
    const position = shape.getAttribute('position');
    return Array.from({ length: position.count }, (_, index) => ({
        x: position.getX(index),
        y: position.getY(index),
    }));
};
/** Whether something is in the way of wings that grow from the shoulders, or of a neck that bends back. */
const isInTheWay = (shape: THREE.BufferGeometry) =>
    listCorners(shape).some(({ x, y }) =>
        y < FROM.neck
            ? y > FROM.shoulders && -x - reachAt(USUAL, y).back > MOST.onBack
            : -x > MOST.atNeck,
    );

it.each(GARMENT_NAMES)('knows what of a garment is a cape: %s', (name) => {
    const { add, shine } = getGarment(name, 0x808080);
    for (const shape of [...(add?.chest ?? []), ...(shine?.chest ?? [])])
        expect(isInTheWay(shape), 'belongs into `cape`').toBe(false);
});

/** How far behind their middle the shoulders of someone in a garment reach, in metres. */
function measureChest(name: 'witch' | 'dryad' | 'birdWarden', garment: GarmentName) {
    const model = createActorModel({ name, color: 0xffffff, height: 2 }, 0.5, vec3(0));
    model.wear?.([getGarment(garment, 0x808080)]);
    let chest: THREE.Mesh | undefined;
    model.body.traverse((one) => {
        if (one.name === 'chest') chest = one as THREE.Mesh;
    });
    if (!chest) throw new Error('Nobody without a chest');
    return Math.max(
        ...listCorners(chest.geometry)
            .filter(({ y }) => y > FROM.shoulders && y < FROM.neck)
            .map(({ x }) => -x),
    );
}

it.each(['capedBodice', 'smock', 'starMantle', 'flightJacket'] as const)(
    'leaves the cape of a %s off a bird, and on everyone else',
    (name) => {
        expect(measureChest('witch', name)).toBeGreaterThan(0.17);
        expect(measureChest('dryad', name)).toBeGreaterThan(0.17);
        expect(measureChest('birdWarden', name)).toBeLessThan(0.15);
    },
);
