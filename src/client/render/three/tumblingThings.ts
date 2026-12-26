import * as THREE from 'three/webgpu';
import { attribute, normalGeometry, positionGeometry, rotate, vec3 } from 'three/tsl';
import { createLayer, four } from './instances.ts';

/** Where the light on them comes from. They are gone too soon for anyone to compare it with the lamps. */
const LIGHT = new THREE.Vector3(-0.4, 1, 0.35).normalize();

/**
 * Solid things that fly, roll or tumble for a moment, all of one shape, whose `color` is multiplied with
 * that of each. `place` is the middle, its height and its size: x, height, z, size. `turn` is its rotation
 * around x, y and z.
 */
export function createTumblingThings(
    scene: THREE.Scene,
    shape: THREE.BufferGeometry,
    capacity: number,
) {
    const place = four('place');
    const turn = four('turn');
    const material = new THREE.MeshBasicNodeMaterial();
    // One axis at a time, so that the order doesn't depend on the renderer.
    const spin = (way: THREE.Node<'vec3'>) =>
        rotate(rotate(rotate(way, vec3(0, 0, turn.z)), vec3(turn.x, 0, 0)), vec3(0, turn.y, 0));
    material.positionNode = spin(positionGeometry.mul(place.w)).add(place.xyz);
    const lit = spin(normalGeometry)
        .dot(vec3(LIGHT.x, LIGHT.y, LIGHT.z))
        .mul(0.4)
        .add(0.6);
    material.colorNode = attribute<'vec3'>('color', 'vec3').mul(four('main').xyz).mul(lit);
    return createLayer(scene, shape, material, ['place', 'turn', 'main'], capacity);
}
