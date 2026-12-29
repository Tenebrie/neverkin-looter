import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { describeModel } from '../../../../../tests/support/monsterModel.ts';
import { createCouple } from './coupleModel.ts';

const MODEL = { name: 'couple', color: 0xe02a3c, height: 2.2 } as const;
const { count, measure } = describeModel(createCouple, MODEL, 0.6);

/** How far they turn within some seconds, in radians, while they go this fast. */
function turnWithin(seconds: number, speed: number): number {
    const { body, sway } = createCouple(
        MODEL,
        0.6,
        (color) => new THREE.MeshStandardNodeMaterial({ color }),
    );
    const turn = body.getObjectByName('turn')!;
    sway?.(0, 1 / 60, 0, undefined);
    const before = turn.rotation.y;
    for (let frame = 1; frame <= seconds * 60; frame++) {
        body.position.x += speed / 60;
        sway?.(frame / 60, 1 / 60, 0, undefined);
    }
    return turn.rotation.y - before;
}

describe('the Couple', () => {
    it('is low-poly, two meshes with one painted material', () => {
        const { triangles, meshes, materials } = count();
        expect(triangles).toBeLessThan(1700);
        expect([meshes, materials]).toEqual([2, 1]);
    });

    it('stands on his shoes, about as tall as it says', () => {
        const { min, max } = measure();
        expect(Math.abs(min.y)).toBeLessThan(0.05);
        expect(max.y).toBeGreaterThan(MODEL.height * 0.85);
        expect(max.y).toBeLessThan(MODEL.height * 1.15);
    });

    it('never walks: it turns on the spot, and faster as it goes', () => {
        expect(turnWithin(2, 0)).toBeGreaterThan(0.5);
        expect(turnWithin(2, 4)).toBeGreaterThan(Math.PI);
    });

    it('flings its gown out as it whirls', () => {
        const getWidth = (box: THREE.Box3) =>
            Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
        const whirling = measure({ name: 'bagSwing', progress: 0.2 }, { seconds: 0.5 });
        expect(getWidth(whirling)).toBeGreaterThan(getWidth(measure()) + 0.2);
    });
});
