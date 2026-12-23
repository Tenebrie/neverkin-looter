import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { createActorModel } from './actorModels.ts';
import { GARMENT_NAMES } from './garments/allGarments.ts';
import { dressActor } from './wornModels.ts';

it('has a hat whose brim shows from above all the way around', () => {
    const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
    const head = new THREE.Group();
    const body = new THREE.Group().add(head);
    dressActor(
        { body, anchors: { head }, materials: [], worn: [], lit: [] },
        [{ name: 'pointedHat', color: 0x3a2560, slot: 'head' }],
        createMaterial,
    );
    body.updateMatrixWorld(true);
    const down = new THREE.Vector3(0, -1, 0);
    for (let around = 0.1; around < Math.PI * 2; around += 0.3) {
        const from = new THREE.Vector3(Math.cos(around) * 0.5, 3, Math.sin(around) * 0.5);
        const [hit] = new THREE.Raycaster(from, down).intersectObject(body);
        // Only faces that look this way are hit, and the top of the brim is the first of them.
        expect(hit?.point.y, `at ${around}`).toBeGreaterThan(0.015);
    }
});

it.each(['dryad', 'witch'] as const)('casts and takes shadows in whatever a %s wears', (name) => {
    const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
    const model = {
        ...createActorModel({ name, color: 0xffffff, height: 2 }, 0.5, vec3(0)),
        worn: [],
        lit: [],
    };
    for (const garment of GARMENT_NAMES) {
        dressActor(model, [{ name: garment, color: 0x808080, slot: 'body' }], createMaterial);
        const unlit: THREE.Object3D[] = [];
        model.body.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return;
            const casts = child.userData['castsShadow'] !== false;
            if (!child.receiveShadow || child.castShadow !== casts) unlit.push(child);
        });
        expect(unlit, garment).toEqual([]);
    }
});
