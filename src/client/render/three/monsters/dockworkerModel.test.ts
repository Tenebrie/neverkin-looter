import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { steadyBreath } from '../../../../../tests/support/steadyBreath.ts';
import type { PlainActorModel, Pose } from '../../renderer.ts';
import { createDockworker } from './dockworkerModel.ts';

steadyBreath();

const WORKER: PlainActorModel = { name: 'dockworker', color: 0xff5a4f, height: 1.3 };

const create = () =>
    createDockworker(WORKER, 0.45, (color) => new THREE.MeshStandardNodeMaterial({ color }));

function getMeshes(body: THREE.Object3D) {
    const meshes: THREE.Mesh[] = [];
    body.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes.push(child as THREE.Mesh);
    });
    return meshes;
}

/** The box around him, as his bones bend him, after a moment in this pose. */
function measure(pose?: { name: Pose; progress: number }) {
    const { body, sway } = create();
    for (let frame = 0; frame < 10; frame++) sway?.(frame / 60, 1 / 60, 0, pose);
    body.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(body, true);
}

describe('the dockworker', () => {
    it('is low-poly, two meshes with one painted material', () => {
        const { body, materials } = create();
        const meshes = getMeshes(body);
        const triangles = meshes.reduce(
            (sum, { geometry }) => sum + geometry.getAttribute('position').count / 3,
            0,
        );
        expect(triangles).toBeLessThan(1400);
        expect(meshes).toHaveLength(2);
        expect(materials).toHaveLength(1);
        for (const { material } of meshes) expect(material).toBe(materials[0]);
    });

    it('stands on his feet, about as tall as he says', () => {
        const box = measure();
        expect(box.min.y).toBeGreaterThan(-0.05);
        expect(box.min.y).toBeLessThan(0.05);
        expect(box.max.y).toBeGreaterThan(WORKER.height * 0.85);
        expect(box.max.y).toBeLessThan(WORKER.height * 1.15);
    });

    it('raises his hook well above his head, half way through the wind-up, before it swings', () => {
        const standing = measure();
        const raised = measure({ name: 'swipe', progress: -0.4 });
        const struck = measure({ name: 'swipe', progress: 0 });
        expect(raised.max.y).toBeGreaterThan(standing.max.y + 0.3);
        expect(struck.max.y).toBeLessThan(standing.max.y + 0.1);
        expect(struck.max.x).toBeGreaterThan(standing.max.x + 0.1);
        expect(struck.min.y).toBeGreaterThan(-0.05);
    });
});
