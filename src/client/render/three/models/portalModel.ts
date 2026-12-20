import * as THREE from 'three/webgpu';
import { atan, float, mix, mx_noise_float, sin, uniform, uv, vec3 } from 'three/tsl';
import { createGlowingMaterial, tint } from '../instances.ts';
import { ramp } from '../colorRamp.ts';
import type { Part, BuildModel } from '../modelParts.ts';

/** It leans back, to face the camera. */
const LEAN = -0.6;
const MIDDLE = 1.55;

const swirls = new Map<number, ReturnType<typeof createSwirl>>();

/** Kept for the next portal of the same colour, because preparing a shader is slow. */
function swirl(color: number) {
    const known = swirls.get(color) ?? createSwirl(color);
    swirls.set(color, known);
    return known;
}

function createSwirl(color: number) {
    const time = uniform(0);
    const point = uv().mul(2).sub(1);
    const distance = point.length();
    const spiral = atan(point.y, point.x).mul(3).add(distance.mul(9)).sub(time.mul(3.4));
    const clouds = mx_noise_float(vec3(point.mul(3), time.mul(0.7)));
    const arms = sin(spiral.add(clouds.mul(2.5)))
        .mul(0.5)
        .add(0.5);
    const heart = ramp(0.55, 0, distance);
    const material = createGlowingMaterial();
    material.colorNode = mix(tint(color), vec3(1, 1, 1), heart.mul(0.6).add(arms.pow(6).mul(0.35)));
    material.opacityNode = arms
        .mul(0.8)
        .add(heart.mul(1.1))
        .add(float(0.25))
        .mul(ramp(1, 0.86, distance));
    return { material, time };
}

/** A swirl of light in a ring of broken stones. */
export const portal: BuildModel = ({ color }, random) => {
    const parts: Part[] = [
        {
            shape: new THREE.CylinderGeometry(1.5, 1.7, 0.16, 10),
            color: 0x57506c,
            at: [0, 0.08, 0],
        },
    ];
    for (let i = 0; i < 11; i++) {
        const angle = (i / 11) * Math.PI * 2 + 0.2;
        const up = Math.sin(angle) * 1.62;
        parts.push({
            shape: new THREE.DodecahedronGeometry(0.2 + random() * 0.1),
            color: i % 3 === 0 ? color : 0x4a4460,
            glow: i % 3 === 0 ? 1.4 : 0,
            at: [Math.cos(angle) * 1.28, MIDDLE + up * Math.cos(LEAN), up * Math.sin(LEAN)],
            turn: [random() * 3, random() * 3, 0],
        });
    }

    const { material, time } = swirl(color);
    const object = new THREE.Mesh(new THREE.CircleGeometry(1, 40), material);
    object.scale.set(1.15, 1.5, 1);
    object.position.y = MIDDLE;
    object.rotation.x = LEAN;
    object.renderOrder = 3;
    const holder = new THREE.Group();
    holder.add(object);
    return {
        parts,
        moving: {
            object: holder,
            update(clock) {
                time.value = clock;
                object.scale.setScalar(1 + Math.sin(clock * 2.3) * 0.025).multiply(OVAL);
            },
        },
        lightHeight: 1.8,
    };
};

const OVAL = new THREE.Vector3(1.15, 1.5, 1);
