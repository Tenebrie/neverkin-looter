import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { steadyBreath } from '../../../../tests/support/steadyBreath.ts';
import type { RatModel } from '../renderer.ts';
import { measureBody } from './actorModels.ts';
import { createRat } from './ratModel.ts';

steadyBreath();

const RUNT: RatModel = {
    name: 'rat',
    color: 0x6fe08a,
    height: 0.8,
    length: 1.2,
    fur: 0x9a8a78,
    growth: 0.5,
    growthKind: 'fronds',
};
const QUILLED: RatModel = { ...RUNT, growth: 1, growthKind: 'quills' };

const createBody = (model: RatModel) =>
    createRat(model, 0.4, (color) => new THREE.MeshStandardNodeMaterial({ color }));

function getMeshes(body: THREE.Object3D) {
    const meshes: THREE.Mesh[] = [];
    body.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes.push(child as THREE.Mesh);
    });
    return meshes;
}

/** The box around it, after it has done what it does for a moment. */
function measure(model: RatModel, pose?: { name: 'rear' | 'bristle'; progress: number }) {
    const { body, sway } = createBody(model);
    for (let frame = 0; frame < 10; frame++) sway?.(frame / 60, 1 / 60, 0, pose);
    body.updateMatrixWorld(true);
    // As its bones bend it.
    return new THREE.Box3().setFromObject(body, true);
}

describe.each([
    ['fronds', RUNT],
    ['quills', QUILLED],
])('a rat with %s', (_growth, model) => {
    it('is pointed at by its body, and not by its tail', () => {
        const { body } = createBody(model);
        const [drawn, picked] = [new THREE.Box3().setFromObject(body, true), measureBody(body)];
        expect(picked.min.x).toBeGreaterThan(drawn.min.x + model.length * 0.5);
        expect(picked.max.x).toBeCloseTo(drawn.max.x, 1);
    });

    it('is low-poly, two meshes with one painted material, so that a swarm is cheap', () => {
        const { body, materials } = createBody(model);
        const meshes = getMeshes(body);
        const triangles = meshes.reduce(
            (sum, { geometry }) => sum + geometry.getAttribute('position').count / 3,
            0,
        );
        expect(triangles).toBeLessThan(1400);
        expect(meshes.length).toBe(2);
        // Only its body casts a shadow.
        expect(meshes.map(({ userData }) => userData.castsShadow as boolean)).toEqual([
            true,
            false,
        ]);
        expect(materials).toHaveLength(1);
        for (const mesh of meshes) {
            expect(mesh.material).toBe(materials[0]);
            expect(mesh.geometry.getAttribute('color')).toBeDefined();
            expect(mesh.geometry.getAttribute('shine')).toBeDefined();
            expect(mesh).toBeInstanceOf(THREE.SkinnedMesh);
        }
    });

    it('stands on its feet, as long as it says', () => {
        const box = measure(model);
        expect(box.min.y).toBeGreaterThan(-0.05);
        expect(box.min.y).toBeLessThan(0.05);
        expect(box.max.x - box.min.x).toBeGreaterThan(model.length);
    });
});

it('rears up on its hind legs before it bites', () => {
    const standing = measure(RUNT);
    const rearing = measure(RUNT, { name: 'rear', progress: -0.05 });
    expect(rearing.max.y).toBeGreaterThan(standing.max.y + 0.3);
    expect(rearing.min.y).toBeGreaterThan(-0.05);
});

it('turns its back and raises its spines before it shoots them', () => {
    const { body, sway } = createBody(QUILLED);
    const tip = () => {
        body.updateMatrixWorld(true);
        return new THREE.Box3().setFromObject(body, true).max.y;
    };
    sway?.(0, 1 / 60, 0, undefined);
    const lying = tip();
    sway?.(1 / 60, 1 / 60, 0, { name: 'bristle', progress: -0.05 });
    expect(tip()).toBeGreaterThan(lying + 0.1);
    const turner = body.children[0];
    expect(turner?.rotation.y).toBeCloseTo(Math.PI, 1);
});
