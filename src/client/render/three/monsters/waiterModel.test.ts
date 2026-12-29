import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { describeModel } from '../../../../../tests/support/monsterModel.ts';
import type { ActorView } from '../../renderer.ts';
import { createWaiter } from './waiterModel.ts';

const MODEL = { name: 'waiter', color: 0xf0402a, height: 2.4 } as const;
const { count, measure } = describeModel(createWaiter, MODEL, 0.4);

/** How far the tray is from level, in radians, at the worst moment of so many. */
function tiltTray(pose: ActorView['pose'], { speed = 0, flash = 0 } = {}): number {
    const { body, sway } = createWaiter(
        MODEL,
        0.4,
        (color) => new THREE.MeshStandardNodeMaterial({ color }),
    );
    const tray = body.getObjectByName('tray')!;
    const up = new THREE.Vector3();
    let most = 0;
    for (let frame = 0; frame < 120; frame++) {
        body.position.x += speed / 60;
        sway?.(frame / 60, 1 / 60, flash, pose);
        body.updateMatrixWorld(true);
        up.setFromMatrixColumn(tray.matrixWorld, 1).normalize();
        most = Math.max(most, Math.acos(Math.min(1, up.y)));
    }
    return most;
}

/** Which way he looks after a while, in the world, as his body faces +x and he goes some way, and then does something. */
function getLook(velocity: { x: number; z: number }, pose?: ActorView['pose']): THREE.Vector3 {
    const { body, sway } = createWaiter(
        MODEL,
        0.4,
        (color) => new THREE.MeshStandardNodeMaterial({ color }),
    );
    for (let frame = 0; frame < 120; frame++) {
        body.position.x += velocity.x / 60;
        body.position.z += velocity.z / 60;
        sway?.(frame / 60, 1 / 60, 0, undefined);
    }
    for (let frame = 0; pose && frame < 12; frame++) sway?.(2 + frame / 60, 1 / 60, 0, pose);
    body.updateMatrixWorld(true);
    const figure = body.getObjectByName('shell')!.parent!;
    return new THREE.Vector3().setFromMatrixColumn(figure.matrixWorld, 0).normalize();
}

describe('the Waiter', () => {
    it('is low-poly, two meshes with one painted material', () => {
        const { triangles, meshes, materials } = count();
        expect(triangles).toBeLessThan(1700);
        expect([meshes, materials]).toEqual([2, 1]);
    });

    it.each([
        { x: 0, z: 3 },
        { x: 0, z: -3 },
        { x: 1.5, z: 2.6 },
    ])('walks sideways: %o', (velocity) => {
        const look = getLook(velocity);
        expect(Math.abs(look.x * velocity.x + look.z * velocity.z) / 3).toBeLessThan(0.1);
    });

    it.each([
        { x: 3, z: 0 },
        { x: -3, z: 0 },
        { x: 3, z: 0.6 },
        { x: -3, z: 0.6 },
        { x: -3, z: -0.6 },
    ])('leads with a shoulder straight ahead or back, and shows his front: %o', (velocity) => {
        const look = getLook(velocity);
        expect(look.x).toBeLessThan(0.6);
        expect(look.x).toBeGreaterThan(0.4);
        // His right, where the tray is, points away from whom he looks at.
        expect(look.z).toBeGreaterThan(0);
    });

    it('faces whom he throws at, and whoever he waits for', () => {
        const spit = { name: 'spit', progress: -0.1 } as const;
        expect(getLook({ x: 3, z: 0 }, spit).x).toBeGreaterThan(0.98);
        expect(getLook({ x: 0, z: 0 }).x).toBeGreaterThan(0.99);
    });

    it('stands on his shoes, about as tall as he says', () => {
        const { min, max } = measure();
        expect(Math.abs(min.y)).toBeLessThan(0.03);
        expect(max.y).toBeGreaterThan(MODEL.height * 0.9);
        expect(max.y).toBeLessThan(MODEL.height * 1.15);
    });

    it('keeps his tray level, whatever happens to the rest of him', () => {
        expect(tiltTray(undefined, { speed: 3 })).toBeLessThan(0.01);
        expect(tiltTray({ name: 'spit', progress: -0.1 })).toBeLessThan(0.01);
        expect(tiltTray({ name: 'spit', progress: 0.2 }, { flash: 1 })).toBeLessThan(0.01);
    });
});
