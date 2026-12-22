import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ActorView } from '../../renderer.ts';

// There can be many monsters, so everything that moves together and has the same colour is one mesh.

export type Place = readonly [number, number, number];

/** A shape that is turned first, and then moved. */
export function part(geometry: THREE.BufferGeometry, at: Place, turn: Place = [0, 0, 0]) {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn));
    return geometry.applyMatrix4(matrix.setPosition(...at));
}

export const join = (material: THREE.Material, ...parts: THREE.BufferGeometry[]) =>
    // Some shapes have an index and others don't, and only the same kind can be joined.
    new THREE.Mesh(
        mergeGeometries(parts.map((shape) => (shape.index ? shape.toNonIndexed() : shape))),
        material,
    );

export const ball = (radius: number, detail = 14) =>
    new THREE.SphereGeometry(radius, detail, detail - 4);

/** From 0 to 1 during the wind-up, and quickly back to 0 after it. */
export function getEffort(pose: ActorView['pose']): number {
    if (!pose) return 0;
    return pose.progress < 0 ? 1 + pose.progress : Math.max(0, 1 - pose.progress * 4);
}
