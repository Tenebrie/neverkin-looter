import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { steadyBreath } from '../../../../../tests/support/steadyBreath.ts';
import type { PlainActorModel } from '../../renderer.ts';
import { createRimeling } from './rimelingModel.ts';

steadyBreath();

const MODEL: PlainActorModel = { name: 'rimeling', color: 0x8fd8ff, height: 1.3 };

const createBody = () =>
    createRimeling(MODEL, 0.45, (color) => new THREE.MeshStandardNodeMaterial({ color }));

function getMeshes(body: THREE.Object3D) {
    const meshes: THREE.Mesh[] = [];
    body.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes.push(child as THREE.Mesh);
    });
    return meshes;
}

/** The box around it, as its bones bend it, at a moment of its attack or standing. */
function measure(progress?: number) {
    const { body, sway } = createBody();
    sway?.(0, 1 / 60, 0, progress === undefined ? undefined : { name: 'swipe', progress });
    body.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(body, true);
}

it('is low-poly, two meshes with one painted material that is not see-through', () => {
    const { body, materials } = createBody();
    const meshes = getMeshes(body);
    const triangles = meshes.reduce(
        (sum, { geometry }) => sum + geometry.getAttribute('position').count / 3,
        0,
    );
    expect(triangles).toBeLessThan(1400);
    expect(meshes).toHaveLength(2);
    expect(materials).toHaveLength(1);
    expect(materials[0]?.transparent).toBe(false);
    for (const mesh of meshes) expect(mesh.material).toBe(materials[0]);
});

it('stands on the ground', () => {
    const { min } = measure();
    expect(min.y).toBeGreaterThan(-0.06);
    expect(min.y).toBeLessThan(0.06);
});

it('raises its arm high before it strikes, and brings it down in front', () => {
    const standing = measure();
    expect(measure(-0.5).max.y).toBeGreaterThan(standing.max.y + 0.2);
    expect(measure(-0.05).max.y).toBeGreaterThan(standing.max.y + 0.3);
    const struck = measure(0.2);
    expect(struck.max.y).toBeLessThan(standing.max.y);
    expect(struck.max.x).toBeGreaterThan(standing.max.x + 0.3);
});
