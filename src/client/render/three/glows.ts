import * as THREE from 'three/webgpu';
import {
    abs,
    cameraProjectionMatrix,
    cameraViewMatrix,
    max,
    min,
    positionGeometry,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { createLayer, four, createGlowingMaterial } from './instances.ts';
import { ramp } from './colorRamp.ts';

/** Soft lights that face the camera. `place` is the centre and size. `shine` is colour and rays. */
export function createGlows(scene: THREE.Scene) {
    const place = four('place');
    const shine = four('shine');
    const material = createGlowingMaterial();
    const centre = cameraViewMatrix.mul(vec4(place.xyz, 1)).xyz;
    const corner = vec3(positionGeometry.xy.mul(2).mul(place.w), 0);
    material.vertexNode = cameraProjectionMatrix.mul(vec4(centre.add(corner), 1));
    const point = uv().mul(2).sub(1);
    const distance = point.length();
    const soft = ramp(1, 0, distance).max(0).pow(3);
    const diagonal = vec2(point.x.add(point.y), point.x.sub(point.y)).mul(0.707);
    const ray = (at: THREE.Node<'vec2'>, length: number) =>
        max(abs(at.x.mul(at.y)).mul(60).oneMinus(), 0)
            .max(0)
            .pow(3)
            .mul(ramp(length, 0, distance));
    const rays = ray(point, 1).add(ray(diagonal, 0.6)).mul(shine.w);
    // The ground would cut them off in a straight line, so they are gone just above it.
    const upright = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).y;
    const height = place.y.add(point.y.mul(place.w).mul(upright));
    const aboveGround = ramp(0, min(place.y, place.w.mul(0.5)).max(0.05), height);
    material.colorNode = shine.xyz.mul(soft.add(rays)).mul(aboveGround);
    const layer = createLayer(
        scene,
        new THREE.PlaneGeometry(1, 1),
        material,
        ['place', 'shine'],
        512,
    );
    layer.mesh.renderOrder = 7;
    return layer;
}
