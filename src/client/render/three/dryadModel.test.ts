import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { ActorModel } from '../renderer.ts';
import { createDryad } from './dryadModel.ts';
import { getGarment } from './garments/allGarments.ts';

const MODEL: ActorModel = { name: 'dryad', color: 0x6fca4f, height: 3.1 };

function createBody() {
    return createDryad(MODEL, 0.6, (color) => new THREE.MeshStandardNodeMaterial({ color }));
}

function getMeshes(body: THREE.Object3D) {
    const meshes: THREE.Mesh[] = [];
    body.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes.push(child as THREE.Mesh);
    });
    return meshes;
}

it('is low-poly, a few meshes with one painted material', () => {
    const { body, materials } = createBody();
    const meshes = getMeshes(body);
    const triangles = meshes.reduce(
        (sum, { geometry }) => sum + geometry.getAttribute('position').count / 3,
        0,
    );
    expect(triangles).toBeGreaterThan(1000);
    expect(triangles).toBeLessThan(2600);
    expect(meshes.length).toBeLessThanOrEqual(20);
    expect(materials).toHaveLength(1);
    for (const mesh of meshes) {
        expect(mesh.material).toBe(materials[0]);
        expect(mesh.geometry.getAttribute('color')).toBeDefined();
    }
});

it('gives every body shapes of its own, so that one can let go of them', () => {
    const [first, second] = [createBody(), createBody()].map(({ body }) => getMeshes(body));
    expect(first?.length).toBe(second?.length);
    first?.forEach((mesh, index) => expect(mesh.geometry).not.toBe(second?.[index]?.geometry));
});

it('stands with its hooves on the ground', () => {
    const { body, sway } = createBody();
    sway?.(0, 1 / 60, 0, undefined);
    body.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(body);
    expect(box.min.y).toBeGreaterThan(-0.05);
    expect(box.min.y).toBeLessThan(0.05);
});

/** Where her corners are and what colours they have, all in one, to tell whether anything changed. */
const describeLook = (body: THREE.Object3D) =>
    getMeshes(body)
        .map(({ geometry }) => {
            const { position, color } = geometry.attributes;
            const sum = [...(color?.array ?? [])].reduce((total, one) => total + one, 0);
            return `${position?.count}:${sum.toFixed(3)}`;
        })
        .join();

it.each([
    ['vest', 'torso'],
    ['longCoat', 'torso'],
    ['ropeBelt', 'waist'],
    ['longGloves', 'hands'],
    ['sneakers', 'hindHooves'],
    ['hoofSocks', 'frontHooves'],
    ['caparison', 'back'],
    ['baskets', 'back'],
] as const)('shows %s on her, and nothing of it once it is off', (name, place) => {
    const { body, wear, sway } = createBody();
    const bare = describeLook(body);
    wear?.([{ ...getGarment(name, 0x446688), place }]);
    expect(describeLook(body)).not.toBe(bare);
    for (let frame = 1; frame < 30; frame++) {
        body.position.x += 0.1;
        sway?.(frame / 60, 1 / 60, 0, undefined);
    }
    body.updateMatrixWorld(true);
    const { min, max } = new THREE.Box3().setFromObject(body, true);
    expect(max.x - min.x).toBeLessThan(4);
    expect(min.y).toBeGreaterThan(-0.08);
    wear?.([]);
    expect(describeLook(body)).toBe(bare);
});
