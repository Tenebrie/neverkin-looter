import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { describeModel } from '../../../../../tests/support/monsterModel.ts';
import { createFootsteps } from './footstepsModel.ts';
import { FOOTSTEPS_LOOKS, getFootstepsShape } from './footstepsShapes.ts';

const MODEL = { name: 'footsteps', color: 0xf8ecd2, height: 0.42 } as const;
const { count, measure } = describeModel(createFootsteps, MODEL, 0.34);

describe('the Footsteps', () => {
    it('are made of little, as there are a dozen at once, one mesh with one painted material', () => {
        const { meshes, materials } = count();
        expect([meshes, materials]).toEqual([1, 1]);
        for (const look of FOOTSTEPS_LOOKS.keys())
            expect(getFootstepsShape(look).getAttribute('position').count / 3).toBeLessThan(500);
    });

    it('stand on the ground', () => {
        const { min, max } = measure();
        expect(Math.abs(min.y)).toBeLessThan(0.03);
        expect(max.y).toBeLessThan(MODEL.height * 1.6);
    });

    it('kick with one shoe, and then with the other', () => {
        const kick = (isLeft: boolean) => {
            const { body, sway } = createFootsteps(
                MODEL,
                0.34,
                (color) => new THREE.MeshStandardNodeMaterial({ color }),
            );
            for (let frame = 0; frame < 30; frame++)
                sway?.(frame / 60, 1 / 60, 0, { name: 'bagSwing', progress: 0.15, isLeft });
            const [right, left] = [body.getObjectByName('right')!, body.getObjectByName('left')!];
            return right.position.x - left.position.x;
        };
        expect(kick(false)).toBeGreaterThan(0.25);
        expect(kick(true)).toBeLessThan(-0.25);
    });
});
