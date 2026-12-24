import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { followHeading, getBodyTurn, tipBody } from './dashingBodies.ts';

describe('followHeading', () => {
    it('goes by how the body moves while it dashes, and by where it faces otherwise', () => {
        const body = new THREE.Group();
        const follow = (x: number, isDashing: boolean) =>
            followHeading(body, { x, y: 0 }, 1, isDashing);
        expect(follow(0, false)).toBe(1);
        expect(follow(-0.1, false)).toBe(1);
        expect(follow(-0.2, true)).toBeCloseTo(Math.PI);
        // Paused, or held up by a wall.
        expect(follow(-0.2, true)).toBeCloseTo(Math.PI);
        expect(follow(-0.2, false)).toBe(1);
        // The next dash knows nothing of the last one, nor of being put somewhere else.
        expect(follow(-0.2, true)).toBe(1);
        expect(follow(40, true)).toBe(1);
    });
});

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
