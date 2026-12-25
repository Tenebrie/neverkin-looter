import * as THREE from 'three/webgpu';
import { expect, test } from 'vitest';
import { createSight } from './sight.ts';

/** From above and the south, as in the game, looking at the origin. */
function lookFrom(light: readonly [number, number, number]) {
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 200);
    camera.position.set(0, 20, 13);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const sight = createSight();
    sight.look(camera, new THREE.Vector3(...light));
    /** A box of this height on the ground, 2 wide. */
    return (x: number, z: number, height = 2) =>
        sight.canSee(
            new THREE.Box3(
                new THREE.Vector3(x - 1, 0, z - 1),
                new THREE.Vector3(x + 1, height, z + 1),
            ),
        );
}

test('sees what is in the picture, and not what is far from it', () => {
    const canSee = lookFrom([0, 30, 0]);
    expect(canSee(0, 0)).toBe(true);
    expect(canSee(14, 0)).toBe(true);
    for (const [x, z] of [
        [45, 0],
        [-45, 0],
        [0, 45],
        [0, -60],
    ] as const)
        expect(canSee(x, z), `${x}, ${z}`).toBe(false);
});

test('sees what is out of the picture while its shadow falls into it', () => {
    // The light is far to the east, so shadows fall to the west.
    const canSee = lookFrom([60, 12, 0]);
    expect(canSee(30, 0, 6)).toBe(true);
    expect(canSee(-30, 0, 6)).toBe(false);
});

test('counts on shadows without an end for what is as high as the light', () => {
    const canSee = lookFrom([60, 5, 0]);
    expect(canSee(40, 0, 9)).toBe(true);
    expect(canSee(-40, 0, 9)).toBe(false);
});
