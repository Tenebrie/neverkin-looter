import * as THREE from 'three/webgpu';
import { float, mix, mx_noise_float, positionGeometry, uniform, vec3 } from 'three/tsl';
import { createGlowingMaterial, tint } from '../instances.ts';
import type { BuiltModel } from '../modelParts.ts';

/** Flames that lick upwards from the origin, two metres high at `size` 1. */
export function createFlames(color: number, size = 1): NonNullable<BuiltModel['moving']> {
    const time = uniform(0);
    const object = new THREE.Group();
    for (const [width, height, brightness, hue] of [
        [0.62, 1.9, 0.9, color],
        [0.4, 1.35, 1.3, 0xffc060],
        [0.2, 0.8, 2, 0xfff0c0],
    ] as const) {
        const material = createGlowingMaterial();
        const up = positionGeometry.y.div(height).add(0.5);
        const at = positionGeometry.mul(vec3(1.6, 1.3, 1.6)).sub(vec3(0, time.mul(3.2), 0));
        const lick = mx_noise_float(at).mul(up).mul(0.55);
        material.positionNode = positionGeometry.add(vec3(lick, 0, lick.mul(0.6)));
        material.colorNode = mix(tint(hue), tint(0xff3a10), up);
        material.opacityNode = float(1).sub(up).max(0).pow(0.7).mul(brightness);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(width, height, 12, 8, true), material);
        flame.position.y = height / 2 + 0.2;
        flame.renderOrder = 3;
        object.add(flame);
    }
    object.scale.setScalar(size);
    return { object, update: (clock) => (time.value = clock) };
}
