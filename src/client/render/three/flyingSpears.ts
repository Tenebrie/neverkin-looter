import * as THREE from 'three/webgpu';
import { cos, mix, positionGeometry, sin, vec3 } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createLayer, four } from './instances.ts';

/**
 * Magic spears, in the air or stuck in someone. `place` is the middle and the length. `aim` is the
 * direction on the ground, how far it points up, the thickness and the brightness.
 */
export const createFlyingSpears = (scene: THREE.Scene) =>
    createShafts(scene, [
        [0, -0.5],
        [0.3, -0.48],
        [0.3, 0.25],
        [1, 0.3],
        [0, 0.5],
    ]);

/** The same, but thick at the bottom and tapering to a point. */
export const createThornShafts = (scene: THREE.Scene) =>
    createShafts(scene, [
        [0, -0.5],
        [1, -0.5],
        [0.8, -0.15],
        [0.45, 0.2],
        [0, 0.5],
    ]);

/** `outline` is how wide it is along its length, from -0.5 to 0.5. */
function createShafts(scene: THREE.Scene, outline: readonly (readonly [number, number])[]) {
    const place = four('place');
    const aim = four('aim');
    const [cosYaw, sinYaw, cosPitch, sinPitch] = [cos(aim.x), sin(aim.x), cos(aim.y), sin(aim.y)];
    const ahead = vec3(cosPitch.mul(cosYaw), sinPitch, cosPitch.mul(sinYaw));
    const up = vec3(sinPitch.mul(cosYaw).negate(), cosPitch, sinPitch.mul(sinYaw).negate());
    const aside = vec3(sinYaw.negate(), 0, cosYaw);

    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    material.positionNode = ahead
        .mul(positionGeometry.y.mul(place.w))
        .add(up.mul(positionGeometry.x.mul(aim.z)))
        .add(aside.mul(positionGeometry.z.mul(aim.z)))
        .add(place.xyz);
    const blade = ramp(0.24, 0.3, positionGeometry.y);
    const shaft = four('main').xyz.mul(ramp(-0.5, 0.25, positionGeometry.y).mul(0.7).add(0.25));
    material.colorNode = mix(shaft, four('hot').xyz.mul(1.6), blade).mul(aim.w);

    const points = outline.map(([x, y]) => new THREE.Vector2(x, y));
    const shape = new THREE.LatheGeometry(points, 6);
    return createLayer(scene, shape, material, ['place', 'aim', 'hot', 'main'], 768);
}
