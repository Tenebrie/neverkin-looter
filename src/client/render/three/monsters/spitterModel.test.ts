import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { steadyBreath } from '../../../../../tests/support/steadyBreath.ts';
import type { SpitterModel } from '../../../../sim/models.ts';
import { createSpitter } from './spitterModel.ts';

steadyBreath();

const FRESH: SpitterModel = { name: 'spitter', color: 0x8fc93a, height: 1.5 };
const BAKED: SpitterModel = { ...FRESH, color: 0xff7a2a, stove: true };

const createBody = (model: SpitterModel) =>
    createSpitter(model, 0.5, (color) => new THREE.MeshStandardNodeMaterial({ color }));

function getMeshes(body: THREE.Object3D) {
    const meshes: THREE.Mesh[] = [];
    body.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes.push(child as THREE.Mesh);
    });
    return meshes;
}

/** The box around it, as its bones bend it, at a moment of its attack or standing. */
function measure(model: SpitterModel, progress?: number) {
    const { body, sway } = createBody(model);
    sway?.(0, 1 / 60, 0, progress === undefined ? undefined : { name: 'spit', progress });
    body.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(body, true);
}
const getWidth = ({ min, max }: THREE.Box3) => max.z - min.z;

describe.each([
    ['a spitter', FRESH],
    ['one with a stove', BAKED],
])('%s', (_name, model) => {
    it('is low-poly, two meshes with one painted material', () => {
        const { body, materials } = createBody(model);
        const meshes = getMeshes(body);
        const triangles = meshes.reduce(
            (sum, { geometry }) => sum + geometry.getAttribute('position').count / 3,
            0,
        );
        expect(triangles).toBeLessThan(1400);
        expect(meshes).toHaveLength(2);
        expect(materials).toHaveLength(1);
        for (const mesh of meshes) expect(mesh.material).toBe(materials[0]);
    });

    it('stands on its feet, also when it is swollen', () => {
        for (const progress of [undefined, -0.5, -0.05]) {
            const { min } = measure(model, progress);
            expect(min.y).toBeGreaterThan(-0.06);
            expect(min.y).toBeLessThan(0.06);
        }
    });

    it('is visibly larger half-way through its wind-up, and largest before the shot', () => {
        const standing = getWidth(measure(model));
        const half = getWidth(measure(model, -0.5));
        const full = getWidth(measure(model, -0.05));
        expect(half).toBeGreaterThan(standing * 1.08);
        expect(full).toBeGreaterThan(standing * 1.3);
        // Nothing left in it.
        expect(getWidth(measure(model, 0.5))).toBeLessThan(half);
    });
});

it('has a chimney only with a stove', () => {
    expect(measure(BAKED).max.y).toBeGreaterThan(measure(FRESH).max.y + 0.15);
});
