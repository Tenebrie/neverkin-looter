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

describe('the Waiter', () => {
    it('is low-poly, two meshes with one painted material', () => {
        const { triangles, meshes, materials } = count();
        expect(triangles).toBeLessThan(1400);
        expect([meshes, materials]).toEqual([2, 1]);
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
