import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { ActorView, GarmentName } from '../renderer.ts';
import { createActorModel } from './actorModels.ts';
import { GARMENT_NAMES, getGarment } from './garments/allGarments.ts';
import { dressActor } from './wornModels.ts';

// Whether the tail and the wings of the bird people stay over their clothes, whatever they wear and do.

const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
const STEP = 1 / 60;
const LASTS = { windup: 0.38, recovery: 0.36 };

type BirdName = 'birdDancer' | 'birdHexdealer' | 'birdWarden';

function createBird(name: BirdName, garments: readonly GarmentName[]) {
    const source = { name, color: 0xffffff, height: 2 };
    const model = { ...createActorModel(source, 0.5, vec3(0)), worn: [], lit: [] };
    if (garments.length > 0)
        dressActor(
            model,
            garments.map((garment) => ({ name: garment, color: 0x808080, slot: 'torso' })),
            createMaterial,
        );
    const [tail, wings, cloths]: THREE.Object3D[][] = [[], [], []];
    model.body.traverse((one) => {
        if (one.name === 'tail') tail?.push(one);
        if (one.name === 'wing') wings?.push(one);
        if (one.name === 'cloth') cloths?.push(one);
    });
    let clock = 0;
    return {
        ...{ body: model.body, tail: tail ?? [], wings: wings ?? [], cloths: cloths ?? [] },
        step(pose?: ActorView['pose']) {
            model.sway?.((clock += STEP), STEP, 0, pose, 1, { worn: 1, isChanged: false });
            model.body.updateMatrixWorld(true);
        },
    };
}
type Bird = ReturnType<typeof createBird>;

const ray = new THREE.Raycaster();
/** How far clothes come out through something that hangs along -y, at most, in metres. `spots` are along it. */
function measureThrough(
    { cloths }: Bird,
    parts: readonly THREE.Object3D[],
    spots: readonly THREE.Vector3[],
): number {
    let most = 0;
    for (const part of parts)
        for (const spot of spots) {
            const from = part.localToWorld(spot.clone());
            const out = new THREE.Vector3(-1, 0, 0).transformDirection(part.matrixWorld);
            ray.set(from, out);
            ray.far = 0.6;
            for (const cloth of cloths) {
                if (!cloth.visible) continue;
                const mesh = cloth as THREE.Mesh;
                mesh.geometry.computeBoundingSphere();
                for (const { distance } of ray.intersectObject(mesh, false))
                    most = Math.max(most, distance);
            }
        }
    return most;
}
const ALONG_TAIL = [0.05, 0.12, 0.2].flatMap((down) =>
    [-0.04, 0, 0.04].map((aside) => new THREE.Vector3(0, -down, aside)),
);
/** On the longest feather of a wing, from halfway down. */
const ALONG_WING = [0.5, 0.7, 0.9].map((part) => new THREE.Vector3(-0.24 * part, -0.98 * part, 0));

/** Stands, runs, turns around and strikes. Returns the most that clothes came through her tail and her wings. */
function live(bird: Bird): number {
    let most = 0;
    const go = (frames: number, act?: (frame: number) => ActorView['pose']) => {
        for (let frame = 0; frame < frames; frame++) {
            bird.step(act?.(frame));
            most = Math.max(
                most,
                measureThrough(bird, bird.tail, ALONG_TAIL),
                measureThrough(bird, bird.wings, ALONG_WING),
            );
        }
    };
    go(30);
    go(60, () => {
        bird.body.position.x += 7 * STEP;
        return undefined;
    });
    go(40);
    bird.body.rotation.y += 2.4;
    go(40);
    for (const name of ['slash', 'overhead', 'lunge', 'pirouette', 'lob'] as const)
        go((LASTS.windup + LASTS.recovery) / STEP, (frame) => {
            const time = frame * STEP - LASTS.windup;
            const progress = time / (time < 0 ? LASTS.windup : LASTS.recovery);
            return { name, progress, lasts: LASTS };
        });
    return most;
}

/** Whatever hangs from the hips of a person, by itself, and some of it over each other. */
const OUTFITS: readonly (readonly GarmentName[])[] = [
    [],
    ...GARMENT_NAMES.filter((name) => {
        const { cloth, slot } = getGarment(name, 0x808080);
        return cloth && slot !== 'back';
    }).map((name) => [name]),
    ['longCoat', 'patchworkSkirt'],
    ['uniformCoat', 'starSkirt', 'pouchBelt'],
    ['gown', 'hitchedSkirt', 'ropeBelt'],
];

describe.each(['birdDancer', 'birdHexdealer', 'birdWarden'] as const)('%s', (name) => {
    it.each(OUTFITS.map((garments) => ({ garments, worn: garments.join(', ') || 'her own' })))(
        'keeps her tail and her wings over $worn',
        ({ garments }) => {
            const bird = createBird(name, garments);
            expect(bird.tail).toHaveLength(4);
            expect(bird.cloths.length).toBeGreaterThan(0);
            expect(live(bird)).toBeLessThan(0.03);
        },
    );
});
