import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { PlainActorModel, Pose } from '../../renderer.ts';
import { createBrute } from './bruteModel.ts';

const BALLAST: PlainActorModel = { name: 'brute', color: 0xb5503c, height: 2.4 };

const create = () =>
    createBrute(BALLAST, 0.85, (color) => new THREE.MeshStandardNodeMaterial({ color }));

function getMeshes(body: THREE.Object3D) {
    const meshes: THREE.Mesh[] = [];
    body.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes.push(child as THREE.Mesh);
    });
    return meshes;
}

/** One who lives for a while, at whatever health he is given. */
function follow() {
    const { body, sway } = create();
    let clock = 0;
    const plates: THREE.Object3D[] = [];
    body.traverse((child) => {
        if (child.name.startsWith('plate')) plates.push(child);
    });
    return {
        body,
        live: (seconds: number, health: number, pose?: { name: Pose; progress: number }) => {
            for (let frame = 0; frame < seconds * 60; frame++) {
                clock += 1 / 60;
                sway?.(clock, 1 / 60, 0, pose, health);
            }
            body.updateMatrixWorld(true);
        },
        /** How many plates can be seen on him and on the ground. */
        count: () => {
            const seen = plates.filter(
                ({ matrixWorld }) => new THREE.Vector3().setFromMatrixScale(matrixWorld).x > 0.5,
            );
            const height = (plate: THREE.Object3D) =>
                new THREE.Vector3().setFromMatrixPosition(plate.matrixWorld).y;
            const lying = seen.filter((plate) => height(plate) < 0.3).length;
            return { worn: seen.length - lying, lying };
        },
    };
}

function measure(pose?: { name: Pose; progress: number }) {
    const { body, live } = follow();
    live(0.2, 1, pose);
    return new THREE.Box3().setFromObject(body, true);
}

describe('Ballast', () => {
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
        expect(box.max.y).toBeGreaterThan(BALLAST.height * 0.85);
        expect(box.max.y).toBeLessThan(BALLAST.height * 1.15);
    });

    it('raises both fists above his head, and brings them down on the ground', () => {
        const standing = measure();
        const raised = measure({ name: 'smash', progress: -0.5 });
        const struck = measure({ name: 'smash', progress: 0 });
        expect(raised.max.y).toBeGreaterThan(standing.max.y + 0.4);
        expect(struck.max.x).toBeGreaterThan(standing.max.x + 0.3);
        expect(struck.max.y).toBeLessThan(standing.max.y);
        expect(struck.min.y).toBeGreaterThan(-0.1);
    });

    it('comes round once with both arms out, and stands as before in the end', () => {
        const { body, live } = follow();
        live(0.2, 1);
        const before = new THREE.Box3().setFromObject(body, true);
        live(0.2, 1, { name: 'swingRound', progress: -0.4 });
        const out = new THREE.Box3().setFromObject(body, true);
        expect(out.max.z - out.min.z).toBeGreaterThan((before.max.z - before.min.z) * 1.25);
        const figure = body.children[0]!;
        const turns = [-0.1, 0, 0.1, 0.2, 0.3, 1].map((progress) => {
            live(1 / 60, 1, { name: 'swingRound', progress });
            return figure.rotation.y;
        });
        for (const [index, turned] of turns.slice(1).entries())
            expect(turned).toBeGreaterThanOrEqual(turns[index] ?? NaN);
        expect(turns.at(-1)).toBeCloseTo(Math.PI * 2);
        live(1, 1);
        const after = new THREE.Box3().setFromObject(body, true);
        expect(after.max.z - after.min.z).toBeCloseTo(before.max.z - before.min.z, 1);
    });

    it('drops plates as he loses health, which lie on the ground before they sink', () => {
        const { live, count } = follow();
        live(0.5, 1);
        expect(count()).toEqual({ worn: 7, lying: 0 });
        live(1.5, 0.55);
        expect(count()).toEqual({ worn: 4, lying: 3 });
        live(8, 0.55);
        expect(count()).toEqual({ worn: 4, lying: 0 });
        live(1.5, 0.05);
        expect(count()).toEqual({ worn: 0, lying: 4 });
    });

    it('leaves a plate where it fell when he walks on', () => {
        const { body, live } = follow();
        live(0.5, 1);
        live(1.5, 0.8);
        const plate = body.getObjectByName('plateRightShoulder');
        const before = plate?.getWorldPosition(new THREE.Vector3());
        body.position.x += 2;
        live(0.1, 0.8);
        expect(plate?.getWorldPosition(new THREE.Vector3()).x).toBeCloseTo(before?.x ?? NaN, 1);
    });

    it('gets its plates back when it is healed', () => {
        const { live, count } = follow();
        live(0.5, 1);
        live(1, 0.05);
        live(1, 1);
        expect(count()).toEqual({ worn: 7, lying: 0 });
    });

    it('has lost them already when it is first seen hurt', () => {
        const { live, count } = follow();
        live(0.1, 0.55);
        expect(count()).toEqual({ worn: 4, lying: 0 });
    });
});
