import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { steadyBreath } from '../../../../../tests/support/steadyBreath.ts';
import type { ActorView, PlainActorModel } from '../../renderer.ts';
import { createMender } from './menderModel.ts';

steadyBreath();

const MODEL: PlainActorModel = { name: 'mender', color: 0x2f9c8c, height: 2.1 };
const RADIUS = 0.45;

const createBody = () =>
    createMender(MODEL, RADIUS, (color) => new THREE.MeshStandardNodeMaterial({ color }));

function getMeshes(body: THREE.Object3D) {
    const meshes: THREE.Mesh[] = [];
    body.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes.push(child as THREE.Mesh);
    });
    return meshes;
}

/** Goes through these poses, a frame each, and measures it as its bones bend it. */
function measure(poses: readonly ActorView['pose'][]) {
    const { body, sway } = createBody();
    for (const [frame, pose] of poses.entries()) sway?.(frame / 60, 1 / 60, 0, pose);
    body.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(body, true);
}
const standing = Array.from({ length: 30 }, () => undefined);
const ring = (progress: number) => ({ name: 'spit' as const, progress });

it('is low-poly, two meshes with one painted material', () => {
    const { body, materials } = createBody();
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

it('stands on its feet, near where it is, with the gull on top', () => {
    const { min, max } = measure(standing);
    expect(Math.abs(min.y)).toBeLessThan(0.08);
    expect(max.z).toBeLessThan(RADIUS * 2);
    expect(max.y).toBeGreaterThan(MODEL.height);
});

it('crouches as it pulls its bell, and the gull flies up when it rings', () => {
    const still = measure(standing);
    const pulling = measure([...standing, ...Array.from({ length: 30 }, () => ring(-0.3))]);
    expect(pulling.max.y).toBeLessThan(still.max.y - 0.1);
    const rung = Array.from({ length: 30 }, (_, index) => ring(index / 30));
    const ringing = measure([...standing, ring(-0.1), ...rung]);
    expect(ringing.max.y).toBeGreaterThan(still.max.y + 0.3);
});

it('shines by a number from its first frame', () => {
    const { body, materials, sway } = createBody();
    sway?.(0, 1 / 60, 0, undefined);
    const values: unknown[] = [];
    materials[0]?.emissiveNode?.traverse((node) => {
        if ('value' in node) values.push(node.value);
    });
    const numbers = values.filter((value) => typeof value === 'number');
    expect(numbers.length).toBeGreaterThan(0);
    expect(numbers.every(Number.isFinite)).toBe(true);
    expect(body.children).toHaveLength(1);
});
