import * as THREE from 'three/webgpu';
import {
    attribute,
    cos,
    float,
    mix,
    mx_noise_float,
    positionGeometry,
    sin,
    uniform,
    vec3,
} from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import { createGlowingMaterial, tint } from '../instances.ts';
import type { BuiltModel } from '../modelParts.ts';

const HEIGHT = 5;
const RADIUS = 0.7;
const MOTES = 46;

/** Light that rises from the sea in slow folds, and motes that drift up in it, from the origin. */
export function createLightColumn(color: number): NonNullable<BuiltModel['moving']> {
    const time = uniform(0);
    const object = new THREE.Group();
    // One veil inside the other, the outer one wider and fainter.
    for (const [radius, brightness, pace] of [
        [RADIUS, 0.24, 0.5],
        [RADIUS * 0.55, 0.34, 0.8],
        [RADIUS * 0.2, 0.4, 1.2],
    ] as const) {
        const shape = new THREE.CylinderGeometry(radius * 0.8, radius, HEIGHT, 20, 12, true);
        shape.translate(0, HEIGHT / 2, 0);
        const up = positionGeometry.y.div(HEIGHT);
        const rising = positionGeometry.mul(vec3(2.2, 0.55, 2.2)).sub(vec3(0, time.mul(pace), 0));
        const folds = mx_noise_float(rising).mul(0.5).add(0.5);
        const material = createGlowingMaterial();
        // It wobbles slowly, like the sea it comes from.
        const lean = sin(time.mul(0.9).sub(up.mul(4)))
            .mul(up)
            .mul(0.07);
        material.positionNode = positionGeometry.add(vec3(lean, 0, lean.mul(0.5)));
        material.colorNode = mix(tint(color), vec3(1, 1, 1), folds.max(0).pow(3).mul(0.2));
        material.opacityNode = float(1)
            .sub(up)
            .max(0)
            .pow(1.4)
            .mul(folds.mul(1.1).add(0.2))
            .mul(brightness);
        const veil = new THREE.Mesh(shape, material);
        veil.renderOrder = 3;
        object.add(veil);
    }
    object.add(createMotes(color, time));
    return { object, update: (clock) => (time.value = clock) };
}

/** Bits of the Bloom that let go of the water, drift up around the middle, and go out. */
function createMotes(color: number, time: THREE.UniformNode<'float', number>): THREE.Mesh {
    const bit = new THREE.OctahedronGeometry(0.032);
    const each = bit.getAttribute('position').count;
    const positions = new Float32Array(MOTES * each * 3);
    const seeds = new Float32Array(MOTES * each);
    for (let i = 0; i < MOTES * each; i++) {
        positions.set(
            (bit.getAttribute('position').array as Float32Array).subarray(
                (i % each) * 3,
                (i % each) * 3 + 3,
            ),
            i * 3,
        );
        seeds[i] = Math.floor(i / each);
    }
    bit.dispose();
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    shape.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));

    const seed = attribute<'float'>('seed', 'float');
    const pick = (step: number) => seed.mul(step).fract();
    const life = time.mul(pick(0.755).mul(0.09).add(0.07)).add(pick(0.618)).fract();
    const angle = seed.mul(2.4).add(time.mul(pick(0.37).mul(0.5).add(0.15)));
    const away = pick(0.569).mul(0.75).add(0.15).mul(RADIUS);
    const size = ramp(0, 0.12, life)
        .mul(ramp(1, 0.6, life))
        .mul(pick(0.291).add(0.6));
    const material = createGlowingMaterial();
    material.positionNode = positionGeometry
        .mul(vec3(1, 1.5, 1))
        .mul(size)
        .add(vec3(cos(angle).mul(away), life.mul(HEIGHT), sin(angle).mul(away)));
    material.colorNode = mix(tint(color), vec3(1, 1, 1), 0.15).mul(1.3);
    const motes = new THREE.Mesh(shape, material);
    motes.renderOrder = 3;
    // They leave the shape that they are drawn from.
    motes.frustumCulled = false;
    return motes;
}
