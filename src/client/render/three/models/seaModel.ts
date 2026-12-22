import * as THREE from 'three/webgpu';
import {
    mix,
    modelWorldMatrix,
    normalWorld, mx_noise_float, positionGeometry, uniform, varying, vec3, vec4 } from 'three/tsl';
import type { SeaModel } from '../../renderer.ts';
import { ramp } from '../colorRamp.ts';
import { tint } from '../instances.ts';
import type { BuildModel } from '../modelParts.ts';

/** About how far apart its corners are, so that the swell shows as facets. */
const FACET = 0.7;
/** Its middle height, under the decks that everyone walks on. */
const LEVEL = -0.6;

/** Thick, slow and green, wobbling like jelly, and glowing faintly by itself. */
export const sea: BuildModel<SeaModel> = ({ width, depth, color }, _random, { light }) => {
    const time = uniform(0);
    const shape = new THREE.PlaneGeometry(
        width,
        depth,
        Math.ceil(width / FACET),
        Math.ceil(depth / FACET),
    );
    shape.rotateX(-Math.PI / 2);
    // From where it is in the world, so that two pieces of sea side by side meet.
    const world = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xz;
    const slow = time.mul(0.22);
    const swell = mx_noise_float(vec3(world.mul(0.2), slow))
        .mul(0.18)
        .add(mx_noise_float(vec3(world.mul(0.6).add(17), slow.mul(1.6))).mul(0.12))
        .add(mx_noise_float(vec3(world.mul(1.3).add(41), slow.mul(2.3))).mul(0.04));
    const lift = varying(swell);
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.25, flatShading: true });
    material.positionNode = positionGeometry.add(vec3(0, swell.add(LEVEL), 0));
    const crest = lift.mul(2.5).add(0.4).clamp(0, 1);
    const body = mix(tint(0x05140f), tint(color), crest);
    material.colorNode = body;
    // Each facet towards the camera catches a little more of the glow, so the swell shows.
    const towards = ramp(0.02, 0.16, normalWorld.z);
    // Lamps on the decks shine on it a little, and its own glow is strongest on the crests.
    material.emissiveNode = body
        .mul(light.at().rgb.mul(0.8))
        .add(tint(color).mul(crest.mul(0.2).add(0.05)))
        .add(tint(0x4fd89a).mul(towards.mul(crest).mul(0.22)));
    const mesh = new THREE.Mesh(shape, material);
    mesh.receiveShadow = true;
    return {
        moving: { object: mesh, update: (clock) => (time.value = clock) },
        replacesFloor: { width, depth },
    };
};
