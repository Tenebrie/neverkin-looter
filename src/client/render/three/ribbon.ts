import type * as THREE from 'three/webgpu';
import {
    cameraProjectionMatrix,
    cameraViewMatrix,
    normalize,
    positionGeometry,
    select,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';

/**
 * A band that faces the camera, along a path through space. Both are functions of 0 to 1. It turns as its path does,
 * unless it is told which way it lies: then it keeps to that however else it bends.
 */
export function createRibbon(
    pathAt: (part: THREE.Node<'float'>) => THREE.Node<'vec3'>,
    widthAt: (part: THREE.Node<'float'>) => THREE.Node<'float'>,
    lying?: (part: THREE.Node<'float'>) => THREE.Node<'vec3'>,
) {
    const part = positionGeometry.x.add(0.5);
    const here = cameraViewMatrix.mul(vec4(pathAt(part), 1)).xyz;
    const step = lying
        ? cameraViewMatrix.mul(vec4(lying(part), 0)).xy
        : cameraViewMatrix.mul(vec4(pathAt(part.add(0.01)), 1)).xy.sub(here.xy);
    const along = select(step.length().greaterThan(0.00001), normalize(step), vec2(1, 0));
    const side = vec2(along.y.negate(), along.x).mul(positionGeometry.y.mul(2).mul(widthAt(part)));
    return cameraProjectionMatrix.mul(vec4(here.add(vec3(side, 0)), 1));
}
