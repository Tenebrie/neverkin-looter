import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { HatName, WeaponName } from '../renderer.ts';
import { createActorModel } from './actorModels.ts';
import { createBodyGhosts } from './bodyGhosts.ts';
import { GARMENT_NAMES } from './garments/allGarments.ts';
import { hatModels } from './hatModels.ts';
import { weaponModels } from './weaponShapes.ts';
import { dressActor } from './wornModels.ts';

const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
const looks = [
    ...GARMENT_NAMES.map((name) => ({ name, slot: 'body' })),
    ...(Object.keys(hatModels) as HatName[]).map((name) => ({ name, slot: 'head' })),
    ...(Object.keys(weaponModels) as WeaponName[]).map((name) => ({ name, slot: 'mainHand' })),
];

it.each(['dancer', 'dryad', 'witch'] as const)(
    'leaves a ghost of a %s, whatever they wear or hold',
    (name) => {
        const model = {
            ...createActorModel({ name, color: 0xffffff, height: 2 }, 0.5, vec3(0)),
            worn: [],
            lit: [],
        };
        for (const [index, look] of looks.entries()) {
            dressActor(model, [{ ...look, color: 0x808080 }], createMaterial);
            const scene = new THREE.Scene();
            const ghosts = createBodyGhosts(scene);
            const leave = () => ghosts.follow(index, model.body, 0xffffff, 0);
            expect(leave, look.name).not.toThrow();
            const [ghost] = scene.children as THREE.Mesh[];
            const { count } = ghost?.geometry.drawRange ?? { count: 0 };
            expect(count, look.name).toBeGreaterThan(0);
            for (const kind of ['position', 'normal']) {
                const values = ghost?.geometry.getAttribute(kind).array.subarray(0, count * 3);
                expect(values?.every(Number.isFinite), `${kind} of ${look.name}`).toBe(true);
            }
        }
    },
);
