import * as THREE from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';
import { GARMENT_NAMES, getGarment } from './garments/allGarments.ts';
import type { Bird } from './testBirds.ts';
import { BIRDS, createBird, gatherFaces, hit, LASTS, MOVING, STEP } from './testBirds.ts';

// Whether the feathers on the thighs of the bird people stay under whatever they wear.

// Nobody here looks at what else grows on her. `birdNeck.test.ts`, `birdHead.test.ts` and `birdClothes.test.ts` test that.
vi.mock('./birdTail.ts', () => ({ growTail: () => ({ edges: [], move() {} }) }));
vi.mock('./birdWings.ts', () => ({ growWings: () => () => {} }));
vi.mock('./birdNeck.ts', () => ({ growNeck: () => () => {} }));
vi.mock('./birdCrest.ts', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    growCrest: () => () => {},
}));

/** Middles of all faces of the feathers and the body under clothes, by the part that they are on. */
function findDown(bird: Bird) {
    const found: { part: THREE.Object3D; at: THREE.Vector3 }[] = [];
    for (const part of bird.legs.filter(({ name }) => name === 'thigh')) {
        const [mesh] = part.children.filter((one) => one instanceof THREE.Mesh);
        const position = (mesh as THREE.Mesh).geometry.getAttribute('position');
        for (let index = 0; index + 2 < position.count; index += 3) {
            const at = new THREE.Vector3();
            for (const one of [index, index + 1, index + 2])
                at.add(new THREE.Vector3().fromBufferAttribute(position, one));
            found.push({ part, at: at.divideScalar(3) });
        }
    }
    return found;
}
/** How much of what is on her thighs is outside of the clothes that hang around them, seen from the middle of each. */
function measureTufts(bird: Bird, down: ReturnType<typeof findDown>): number {
    const cloths = gatherFaces(bird.cloths);
    const through = down.filter(({ part, at }) => {
        const start = part.localToWorld(new THREE.Vector3(0, at.y, 0));
        const inside = part.localToWorld(at.clone());
        return hit(start, inside, cloths).length > 0;
    });
    return through.length / down.length;
}

const ALL_CLOTHES = GARMENT_NAMES.filter((name) => {
    const { slot, place } = getGarment(name, 0x808080);
    return !place && ['legs', 'feet', 'torso', 'waist', 'hands'].includes(slot);
});

describe.each(BIRDS)('the feathers of a %s', (name) => {
    it.each([[], ...ALL_CLOTHES.map((one) => [one])])('stay under %s', (...garments) => {
        const bird = createBird(name, garments);
        const down = findDown(bird);
        let [sum, count] = [0, 0];
        for (const way of [
            'running and stopping',
            'turning around in a run',
            'striking all around',
        ])
            for (let time = 0; time < 0.75; time += STEP) {
                const { facing = 0, speed = 0, move } = MOVING[way]?.(time) ?? {};
                bird.body.rotation.y = -facing;
                bird.body.position.x += speed * STEP * Math.cos(facing);
                bird.body.position.z += speed * STEP * Math.sin(facing);
                const progress = (time - LASTS.windup) / LASTS.windup;
                bird.step(move && { name: move, progress, lasts: LASTS });
                if (++count % 5 === 0) sum += measureTufts(bird, down);
            }
        // Silk crosses her legs in quick turns, and what is on them with it.
        expect((sum / count) * 5).toBeLessThan(name === 'birdDancer' ? 0.018 : 0.002);
    });
});
