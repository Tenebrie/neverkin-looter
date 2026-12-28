import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { getBodyTurn, knockBody, tipBody } from './tippedBodies.ts';

describe('tipBody', () => {
    const top = (body: THREE.Object3D) => new THREE.Vector3(0, 1, 0).applyEuler(body.rotation);

    it.each([0, 1, Math.PI / 2, Math.PI, -2])(
        'tips over towards %d, whichever way it faces',
        (way) => {
            for (const facing of [0, 0.7, 3, -2]) {
                const body = new THREE.Group();
                tipBody(body, facing, way, 0.5);
                const { x, y, z } = top(body);
                expect(x).toBeCloseTo(Math.sin(0.5) * Math.cos(way));
                expect(z).toBeCloseTo(Math.sin(0.5) * Math.sin(way));
                expect(y).toBeCloseTo(Math.cos(0.5));
                expect(getBodyTurn(body)).toBe(-facing);
                tipBody(body, facing, way, 0);
                expect(getBodyTurn(body)).toBeCloseTo(-facing);
                expect(top(body).y).toBeCloseTo(1);
            }
        },
    );
});

it('keeps the end of a long body above the ground as it is knocked over, whichever way it faces', () => {
    // Twice as long as it is wide.
    const shape = {
        low: 0,
        getReach: (_: number, way: number) => (Math.abs(Math.cos(way)) > 0.7 ? 1 : 0.5),
    };
    for (const facing of [0, 2, -1])
        for (const [way, reach] of [
            [facing, 1],
            [facing + Math.PI, 1],
            [facing + Math.PI / 2, 0.5],
        ] as const) {
            const body = new THREE.Group();
            tipBody(body, facing, 0, 0);
            const flinch = { x: Math.cos(way), y: Math.sin(way) };
            knockBody(body, { give: { x: 0, y: 0 }, flinch }, shape);
            body.updateMatrixWorld(true);
            // The end that it falls towards, in the space of the body.
            const end = body.worldToLocal(new THREE.Vector3(flinch.x, 0, flinch.y)).setY(0);
            const { y } = body.localToWorld(end.setLength(reach));
            expect(y).toBeCloseTo(0);
        }
});
