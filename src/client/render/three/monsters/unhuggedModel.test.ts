import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { steadyBreath } from '../../../../../tests/support/steadyBreath.ts';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import { createUnhugged } from './unhuggedModel.ts';

steadyBreath();

const MODEL: PlainActorModel = { name: 'unhugged', color: 0xd8306a, height: 3.3 };
const RADIUS = 1.2;

const createBody = () =>
    createUnhugged(MODEL, RADIUS, (color) => new THREE.MeshStandardNodeMaterial({ color }));

function getMeshes(body: THREE.Object3D) {
    const meshes: THREE.Mesh[] = [];
    body.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes.push(child as THREE.Mesh);
    });
    return meshes;
}

/** The box around it, as its bones bend it, after it has held this for a moment. */
function measure(pose?: ActorView['pose']) {
    const { body, sway } = createBody();
    for (let frame = 0; frame < 30; frame++) sway?.(frame / 60, 1 / 60, 0, pose);
    body.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(body, true);
}

const widthOf = ({ min, max }: THREE.Box3) => max.z - min.z;

it('is within the budget of a boss, with one painted material', () => {
    const { body, materials } = createBody();
    const meshes = getMeshes(body);
    const triangles = meshes.reduce(
        (sum, { geometry }) => sum + geometry.getAttribute('position').count / 3,
        0,
    );
    expect(triangles).toBeLessThan(3500);
    expect(meshes).toHaveLength(2);
    expect(materials).toHaveLength(1);
    for (const { material } of meshes) expect(material).toBe(materials[0]);
});

it('stands on its feet, as tall as it says', () => {
    const { min, max } = measure();
    expect(Math.abs(min.y)).toBeLessThan(0.12);
    expect(Math.abs(max.y - MODEL.height)).toBeLessThan(0.3);
});

it('opens its arms wide before the embrace, and shuts them around whoever is there', () => {
    const standing = widthOf(measure());
    // Half of the wind-up is left to read it.
    const open = widthOf(measure({ name: 'embrace', progress: -0.5 }));
    const shut = widthOf(measure({ name: 'embrace', progress: 0.15 }));
    expect(open).toBeGreaterThan(standing * 2);
    expect(shut).toBeLessThan(open * 0.6);
});

it('hides its face before it sobs, and beats the ground with every burst', () => {
    const raised = measure({ name: 'erupt', progress: 0.2 });
    const beating = measure({ name: 'erupt', progress: 0.33 });
    const hiding = measure({ name: 'erupt', progress: -0.4 });
    // Its hands are at its face, so nothing of it reaches far ahead, nor its tears.
    expect(hiding.max.x).toBeLessThan(beating.max.x - 0.5);
    expect(beating.max.y).toBeLessThan(raised.max.y - 0.3);
});
