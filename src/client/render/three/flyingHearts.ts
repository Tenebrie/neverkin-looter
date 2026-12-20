import * as THREE from 'three/webgpu';
import {
    cameraProjectionMatrix,
    cameraViewMatrix,
    fwidth,
    max,
    positionGeometry,
    uv,
    vec3,
    vec4,
} from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createLayer, four } from './instances.ts';

/** They face the camera. `place` is the centre and size. */
export function createFlyingHearts(scene: THREE.Scene) {
    const place = four('place');
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const center = cameraViewMatrix.mul(vec4(place.xyz, 1)).xyz;
    const corner = vec3(positionGeometry.xy.mul(2).mul(place.w), 0);
    material.vertexNode = cameraProjectionMatrix.mul(vec4(center.add(corner), 1));
    const point = uv().mul(2.6).sub(1.3);
    const y = point.y.add(0.1);
    const round = point.x.mul(point.x).add(y.mul(y)).sub(1);
    const heart = round.mul(round).mul(round).sub(point.x.mul(point.x).mul(y).mul(y).mul(y));
    material.colorNode = four('tint').xyz.mul(point.y.mul(0.25).add(1));
    // Equally sharp all around, and at any size.
    material.opacityNode = ramp(1, -1, heart.div(max(fwidth(heart), 0.0001)));
    const quad = new THREE.PlaneGeometry(1, 1);
    const layer = createLayer(scene, quad, material, ['place', 'tint'], 128);
    layer.mesh.renderOrder = 8;
    return layer;
}
