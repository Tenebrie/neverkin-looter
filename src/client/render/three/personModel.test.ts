import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { getGarment } from './garments/allGarments.ts';
import { createWitch, createWitchEnby, createWitchMan } from './witchModel.ts';

const STEP = 1 / 60;
const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });
const createOne = (create = createWitch) => {
    const witch = create({ name: 'witch', color: 0xffffff, height: 2 }, 0.5, createMaterial);
    return { ...witch, sway: witch.sway!, wear: witch.wear! };
};
const getBox = (body: THREE.Object3D) => {
    body.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(body, true);
};
const getPositions = (body: THREE.Object3D) => {
    const found: THREE.BufferAttribute[] = [];
    body.traverse((one) => {
        const { geometry } = one as Partial<THREE.Mesh>;
        const position = geometry?.getAttribute('position');
        if (position instanceof THREE.BufferAttribute) found.push(position);
    });
    return found;
};
const countTriangles = (body: THREE.Object3D) =>
    getPositions(body).reduce((sum, { count }) => sum + count / 3, 0);
const isSound = (body: THREE.Object3D) =>
    getPositions(body).every(({ array }) => array.every((value) => Number.isFinite(value)));

describe('a person', () => {
    it.each([
        ['hers', createWitch],
        ['his', createWitchMan],
        ['theirs', createWitchEnby],
    ])('stands on the ground, about as tall as a person: %s', (_name, create) => {
        const { body, sway } = createOne(create);
        for (let frame = 0; frame < 90; frame++) sway(frame * STEP, STEP, 0, undefined);
        const { min, max } = getBox(body);
        expect(Math.abs(min.y)).toBeLessThan(0.05);
        expect(max.y).toBeGreaterThan(1.8);
        expect(max.y).toBeLessThan(2.3);
        // Their curls take the most, and the cards that float over their hand are as detailed as a deck.
        expect(countTriangles(body)).toBeLessThan(5000);
    });

    it('stands on the whole of its soles, from the heels to the toes', () => {
        const { body, sway } = createOne();
        for (let frame = 0; frame < 90; frame++) sway(frame * STEP, STEP, 0, undefined);
        body.updateMatrixWorld(true);
        const point = new THREE.Vector3();
        for (const side of [-1, 1]) {
            const touching: number[] = [];
            body.traverse((one) => {
                const position = (one as Partial<THREE.Mesh>).geometry?.getAttribute('position');
                for (let index = 0; index < (position?.count ?? 0); index++) {
                    point.fromBufferAttribute(position!, index).applyMatrix4(one.matrixWorld);
                    if (Math.abs(point.y) < 0.015 && point.z * side > 0) touching.push(point.x);
                }
            });
            expect(Math.max(...touching) - Math.min(...touching)).toBeGreaterThan(0.22);
        }
    });

    it('changes clothes, and gets its own back', () => {
        const { body, wear } = createOne();
        const own = countTriangles(body);
        wear([getGarment('longCoat', 0x444444), getGarment('sneakers', 0x445566)]);
        expect(countTriangles(body)).not.toBe(own);
        wear([]);
        expect(countTriangles(body)).toBe(own);
    });

    it('has cloth that trails while running, settles afterwards, and survives a teleport', () => {
        const { body, sway } = createOne();
        let clock = 0;
        const run = (frames: number, speed: number) => {
            for (let frame = 0; frame < frames; frame++) {
                body.position.x += speed * STEP;
                sway((clock += STEP), STEP, 0, undefined);
            }
            const { min, max } = getBox(body);
            return { behind: body.position.x - min.x, ahead: max.x - body.position.x };
        };
        const standing = run(120, 0);
        expect(run(60, 8).behind).toBeGreaterThan(standing.behind + 0.1);
        expect(run(180, 0).behind).toBeCloseTo(standing.behind, 1);
        body.position.x += 500;
        expect(run(1, 0).behind).toBeLessThan(1);
        expect(isSound(body)).toBe(true);
    });

    it('keeps its cloth in one piece when frames are very slow', () => {
        const { body, sway } = createOne();
        for (let frame = 0; frame < 60; frame++) {
            body.position.x += frame % 20 < 10 ? 0.8 : -0.8;
            body.rotation.y += 0.9;
            sway(frame * 0.1, 0.1, 0, undefined);
        }
        const { min, max } = getBox(body);
        expect(max.x - min.x).toBeLessThan(2.5);
        expect(isSound(body)).toBe(true);
    });
});
