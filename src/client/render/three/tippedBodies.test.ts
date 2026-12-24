import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { getBodyTurn, tipBody } from './tippedBodies.ts';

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
