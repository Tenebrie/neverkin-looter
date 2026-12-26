import * as THREE from 'three/webgpu';
import {
    cameraProjectionMatrix,
    cameraViewMatrix,
    max,
    normalize,
    select,
    vec2,
    vec4,
} from 'three/tsl';

/**
 * How far something moves the picture behind it, as a part of the screen: `metres` to the left of `lying`, which is a
 * direction in the world, as seen at `at`.
 */
export function getPush(
    lying: THREE.Node<'vec3'>,
    at: THREE.Node<'vec3'>,
    metres: THREE.Node<'float'>,
): THREE.Node<'vec2'> {
    const seen = cameraViewMatrix.mul(vec4(lying, 0)).xy;
    const along = select(seen.length().greaterThan(0.00001), normalize(seen), vec2(1, 0));
    return toScreen(vec2(along.y.negate(), along.x).mul(metres), at);
}

/** Metres to the right and up, as seen by the camera at a place in the world, as a part of the screen. */
export function toScreen(metres: THREE.Node<'vec2'>, at: THREE.Node<'vec3'>): THREE.Node<'vec2'> {
    const depth = max(cameraViewMatrix.mul(vec4(at, 1)).z.negate(), 0.5);
    // From -1 to 1 upwards, to 0 to 1 downwards.
    return cameraProjectionMatrix
        .mul(vec4(metres, 0, 0))
        .xy.div(depth)
        .mul(vec2(0.5, -0.5));
}

/** For what is drawn into `Stage.air`: adds up how far each of its pixels moves the picture. */
export function createBentAir(vertex: THREE.Node<'vec4'>, push: THREE.Node<'vec2'>) {
    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
    });
    material.vertexNode = vertex;
    material.outputNode = vec4(push, 0, 0);
    return material;
}
