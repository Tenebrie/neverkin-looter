import * as THREE from 'three/webgpu';
import {
    abs,
    max,
    mix,
    mx_noise_float,
    normalWorld,
    positionGeometry,
    positionWorld,
    uniform,
    varying,
    vec3,
} from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { tint } from './instances.ts';
import type { LightMap } from './lightMap.ts';

/** About how far apart its corners are, so that the swell shows as facets. */
const FACET = 0.7;
/** Its middle height, under the decks that everyone walks on. */
const LEVEL = -0.6;
/** How far from the town it starts to fade into the dark of the night, and where it is gone. */
const FADE = { from: 7, to: 21 };
const GREEN = 0x2a7a55;
/** Any smoother, and it mirrors the lamp above the town in a patch of glaring facets. */
const ROUGHNESS = 0.6;

/**
 * The sea all around the town, a rectangle around the origin: thick, slow and green, wobbling like
 * jelly, and glowing faintly by itself.
 */
export function createSea(light: LightMap, town: { width: number; height: number }) {
    const time = uniform(0);
    const [width, depth] = [town.width + FADE.to * 2, town.height + FADE.to * 2];
    const shape = new THREE.PlaneGeometry(
        width,
        depth,
        Math.ceil(width / FACET),
        Math.ceil(depth / FACET),
    );
    shape.rotateX(-Math.PI / 2);
    const place = positionGeometry.xz;
    const slow = time.mul(0.22);
    const swell = mx_noise_float(vec3(place.mul(0.2), slow))
        .mul(0.18)
        .add(mx_noise_float(vec3(place.mul(0.6).add(17), slow.mul(1.6))).mul(0.12))
        .add(mx_noise_float(vec3(place.mul(1.3).add(41), slow.mul(2.3))).mul(0.04));
    const lift = varying(swell);
    const material = new THREE.MeshStandardNodeMaterial({ flatShading: true });
    material.positionNode = positionGeometry.add(vec3(0, swell.add(LEVEL), 0));
    const crest = lift.mul(2.5).add(0.4).clamp(0, 1);
    const outside = max(
        abs(positionWorld.x).sub(town.width / 2),
        abs(positionWorld.z).sub(town.height / 2),
    );
    const night = ramp(FADE.to - 1, FADE.from, outside);
    const body = mix(tint(0x05140f), tint(GREEN), crest).mul(night);
    material.colorNode = body;
    material.roughnessNode = mix(1, ROUGHNESS, night);
    // Each facet towards the camera catches a little more of the glow, so the swell shows.
    const towards = ramp(0.02, 0.16, normalWorld.z);
    // Lamps on the decks shine on it a little, and its own glow is strongest on the crests.
    material.emissiveNode = body
        .mul(light.at().rgb.mul(0.8))
        .add(tint(GREEN).mul(crest.mul(0.2).add(0.05)).mul(night))
        .add(tint(0x4fd89a).mul(towards.mul(crest).mul(0.22)).mul(night));
    const object = new THREE.Mesh(shape, material);
    object.receiveShadow = true;
    return { object, setTime: (clock: number) => (time.value = clock) };
}
