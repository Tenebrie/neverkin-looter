import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { ActorModel } from '../renderer.ts';
import { createDryad, createDryadEnby, createDryadMan } from './dryadModel.ts';
import { createWitchDeer, createWitchDeerEnby, createWitchDeerMan } from './witchDeer.ts';
import { getGarment } from './garments/allGarments.ts';

const MODEL: ActorModel = { name: 'dryad', color: 0x6fca4f, height: 3.1 };

const LOOKS = [
    // Leaves laid over each other take more triangles than long locks.
    ['hers', createDryad, 2600],
    ['his', createDryadMan, 3200],
    ['theirs', createDryadEnby, 3200],
] as const;

function createBody(create = createDryad) {
    return create(MODEL, 0.6, (color) => new THREE.MeshStandardNodeMaterial({ color }));
}

function getMeshes(body: THREE.Object3D) {
    const meshes: THREE.Mesh[] = [];
    body.traverse((child) => {
        if (child instanceof THREE.Mesh) meshes.push(child as THREE.Mesh);
    });
    return meshes;
}

it.each(LOOKS)('is low-poly, a few meshes with one painted material: %s', (_name, create, most) => {
    const { body, materials } = createBody(create);
    const meshes = getMeshes(body);
    const triangles = meshes.reduce(
        (sum, { geometry }) => sum + geometry.getAttribute('position').count / 3,
        0,
    );
    expect(triangles).toBeGreaterThan(1000);
    expect(triangles).toBeLessThan(most);
    expect(meshes.length).toBeLessThanOrEqual(20);
    expect(materials).toHaveLength(1);
    for (const mesh of meshes) {
        expect(mesh.material).toBe(materials[0]);
        expect(mesh.geometry.getAttribute('color')).toBeDefined();
    }
});

it.each([
    ['hers', createWitchDeer],
    ['his', createWitchDeerMan],
    ['theirs', createWitchDeerEnby],
] as const)('has cards that follow the hand of a Hexdealer on four legs: %s', (_name, create) => {
    const { body, sway } = createBody(create);
    for (let frame = 0; frame < 60; frame++) sway?.(frame / 60, 1 / 60, 0, undefined);
    body.updateMatrixWorld(true);
    const cards = getMeshes(body).filter(({ userData }) => userData['castsShadow'] === false);
    expect(cards.length).toBeGreaterThanOrEqual(3);
    for (const card of cards) {
        const { x, y, z } = card.getWorldPosition(new THREE.Vector3());
        // In front of them, to their left, and between their waist and their eyes.
        expect(x).toBeGreaterThan(0.4);
        expect(z).toBeLessThan(0);
        expect(y).toBeGreaterThan(1.7);
        expect(y).toBeLessThan(3);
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

it.each(LOOKS)('wears a vest over the skin on every side: %s', (_name, create) => {
    const { body, wear } = createBody(create);
    /** How far everything at chest height reaches ahead, back and to the side. */
    const getReach = () => {
        body.updateMatrixWorld(true);
        const at = new THREE.Vector3();
        const chest = getMeshes(body).find(({ geometry }) => {
            geometry.computeBoundingBox();
            const { min, max } = geometry.boundingBox ?? new THREE.Box3();
            // From the waist to the neck, as seen from the waist.
            return Math.abs(min.y - 0.24) < 0.03 && Math.abs(max.y - 0.8) < 0.03;
        });
        if (!chest) throw new Error('No chest');
        const position = chest.geometry.getAttribute('position');
        const box = new THREE.Box3();
        for (let index = 0; index < position.count; index++) {
            at.fromBufferAttribute(position, index);
            if (at.y > 0.4 && at.y < 0.55) box.expandByPoint(at);
        }
        return box;
    };
    const bare = getReach();
    wear?.([getGarment('vest', 0x446688)]);
    const dressed = getReach();
    expect(dressed.max.x).toBeGreaterThan(bare.max.x);
    expect(dressed.min.x).toBeLessThan(bare.min.x);
    expect(dressed.max.z).toBeGreaterThan(bare.max.z);
});

it.each([
    ['whirl', 'hind'],
    ['kick', 'front'],
] as const)('goes around in a %s on her %s hooves, which stay on the ground', (name, standing) => {
    const { body, sway } = createBody();
    const step = 1 / 120;
    const lasts = { windup: 0.4, recovery: 0.6 };
    for (let frame = 0; frame < 30; frame++) sway?.(frame * step, step, 0, undefined);
    /** The middle of the lowest corners of all, which are those of the hooves that she stands on. */
    const findStanding = () => {
        body.updateMatrixWorld(true);
        const corners: THREE.Vector3[] = [];
        for (const mesh of getMeshes(body)) {
            const position = mesh.geometry.getAttribute('position');
            for (let index = 0; index < position.count; index++)
                corners.push(
                    new THREE.Vector3()
                        .fromBufferAttribute(position, index)
                        .applyMatrix4(mesh.matrixWorld),
                );
        }
        const lowest = Math.min(...corners.map(({ y }) => y));
        const box = new THREE.Box3().setFromPoints(corners.filter(({ y }) => y < lowest + 0.05));
        return { lowest, middle: box.getCenter(new THREE.Vector3()) };
    };
    const wanted = (standing === 'hind' ? -0.58 : 0.32) * 1.28;
    // Halfway around, where hooves that swing along would be the furthest away.
    const halfway = name === 'whirl' ? 0.08 : 0;
    for (let progress = -1; progress <= halfway;) {
        sway?.(1 + progress, step, 0, { name, progress, lasts });
        progress += step / (progress < 0 ? lasts.windup : lasts.recovery);
    }
    const { lowest, middle } = findStanding();
    expect(Math.abs(lowest)).toBeLessThan(0.08);
    expect(Math.abs(middle.x - wanted)).toBeLessThan(0.15);
});
