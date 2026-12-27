import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { GarmentName } from '../../../sim/models.ts';
import { createActorModel } from './actorModels.ts';
import { dressActor } from './wornModels.ts';

const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
const FRAME = 1 / 120;
const isMesh = (one: THREE.Object3D): one is THREE.Mesh => one instanceof THREE.Mesh;
/** The garments whose cloth hangs lowest, and the clothes that they come in. */
const WORN: readonly (readonly [GarmentName, string] | undefined)[] = [
    undefined,
    ['patchworkSkirt', 'legs'],
    ['kneeSkirt', 'legs'],
    ['starSkirt', 'legs'],
    ['longCoat', 'torso'],
    ['smock', 'torso'],
];
/** Hair flicks now and then, which a few corners may do. Cloth that trembles does it in thousands. */
const FEW = 10;

/** How often a corner of something changes its way by more than 4 mm from one frame to the next, in half a second. */
function countJerks(
    name: 'witch' | 'witchMan' | 'dancer',
    worn: (typeof WORN)[number],
    seat: boolean,
) {
    const source = { name, color: 0xffffff, height: 2 };
    const model = { ...createActorModel(source, 0.5, vec3(0)), worn: [], lit: [] };
    if (worn)
        dressActor(model, [{ name: worn[0], color: 0x808080, slot: worn[1] }], createMaterial);
    if (seat) model.sit?.({ at: new THREE.Vector3(0, 1.6, 0), turn: 0.2, pitch: 0 });
    const before = new Map<THREE.Mesh, readonly Float32Array[]>();
    let jerks = 0;
    for (let frame = 1; frame <= 240; frame++) {
        model.sway?.(frame * FRAME, FRAME, 0, undefined, 1, { worn: 1, isChanged: false });
        if (frame < 180) continue;
        model.body.traverse((mesh) => {
            if (!isMesh(mesh)) return;
            const shape = mesh.geometry;
            const now = Float32Array.from(shape.getAttribute('position').array);
            const [one, two] = before.get(mesh) ?? [];
            if (one && two)
                now.forEach((value, index) => {
                    const straightOn = 2 * (one[index] ?? 0) - (two[index] ?? 0);
                    if (Math.abs(value - straightOn) > 0.004) jerks++;
                });
            before.set(mesh, one ? [now, one] : [now]);
        });
    }
    return jerks;
}

it.each(['witch', 'witchMan', 'dancer'] as const)(
    'hangs still on a %s, standing or riding',
    (name) => {
        for (const worn of WORN)
            for (const isRiding of [false, true])
                expect(countJerks(name, worn, isRiding), `${worn?.[0]}, ${isRiding}`).toBeLessThan(
                    FEW,
                );
    },
);
