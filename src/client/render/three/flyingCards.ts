import * as THREE from 'three/webgpu';
import { abs, max, mix, positionGeometry, rotate, uv, vec3 } from 'three/tsl';
import { createLayer, four } from './instances.ts';
import { ramp } from './colorRamp.ts';

/**
 * Tarot cards in the air. `place` is the centre and height of a card. `turn` is its rotation around
 * x, y and z, and its brightness.
 */
export function createFlyingCards(scene: THREE.Scene) {
    const place = four('place');
    const turn = four('turn');
    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    const flat = vec3(positionGeometry.x.mul(0.62), positionGeometry.y, 0).mul(place.w);
    // One axis at a time, so that the order doesn't depend on the renderer.
    const spun = rotate(flat, vec3(0, 0, turn.z));
    const tipped = rotate(spun, vec3(turn.x, 0, 0));
    material.positionNode = rotate(tipped, vec3(0, turn.y, 0)).add(place.xyz);

    const point = uv().mul(2).sub(1).abs();
    const edge = max(point.x, point.y.mul(1.02));
    const frame = ramp(0.74, 0.8, edge).mul(ramp(0.97, 0.91, edge));
    const diamond = point.x.mul(1.1).add(point.y.mul(1.5));
    const sign = ramp(0.62, 0.54, diamond).mul(ramp(0.26, 0.34, abs(diamond.sub(0.12))));
    const eye = ramp(0.2, 0.12, diamond);
    const ink = four('main').xyz;
    const lit = mix(ink.mul(0.12), ink.mul(1.3), frame.add(sign).clamp(0, 1));
    material.colorNode = mix(lit, four('hot').xyz.mul(2), eye).mul(turn.w);
    const shape = new THREE.PlaneGeometry(1, 1);
    return createLayer(scene, shape, material, ['place', 'turn', 'hot', 'main'], 256);
}
