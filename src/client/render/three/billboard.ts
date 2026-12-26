import type * as THREE from 'three/webgpu';
import {
    cameraProjectionMatrix,
    cameraViewMatrix,
    cos,
    positionGeometry,
    sin,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';

/** How much closer to the camera than its middle it is drawn, so that the body it is on doesn't hide it. */
const IN_FRONT = 0.9;

/** A square that faces the camera. `place` is its middle and half its width, and `turn` how far it is turned. */
export function createBillboard(place: THREE.Node<'vec4'>, turn: THREE.Node<'float'>) {
    const centre = cameraViewMatrix.mul(vec4(place.xyz, 1)).xyz;
    const { x, y } = positionGeometry.xy.mul(2).mul(place.w);
    const turned = vec2(
        x.mul(cos(turn)).sub(y.mul(sin(turn))),
        x.mul(sin(turn)).add(y.mul(cos(turn))),
    );
    return cameraProjectionMatrix.mul(vec4(centre.add(vec3(turned, IN_FRONT)), 1));
}
