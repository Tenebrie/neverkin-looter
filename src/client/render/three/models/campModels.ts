import * as THREE from 'three/webgpu';
import { float, mix, mx_noise_float, positionGeometry, uniform, vec3 } from 'three/tsl';
import { createGlowingMaterial, tint } from '../instances.ts';
import type { BuildModel, BuiltModel, Part } from '../modelParts.ts';

const TAU = Math.PI * 2;

/** Stones around burning wood, and flames that lick upwards. */
export const bonfire: BuildModel = ({ color }, random) => {
    const parts: Part[] = [];
    for (let i = 0; i < 9; i++) {
        const angle = (i / 9) * TAU;
        parts.push({
            shape: new THREE.DodecahedronGeometry(0.26 + random() * 0.08),
            color: 0x6c6878,
            at: [Math.cos(angle) * 0.95, 0.12, Math.sin(angle) * 0.95],
            turn: [random() * 3, random() * 3, 0],
        });
    }
    for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * TAU + 0.4;
        parts.push({
            shape: new THREE.CylinderGeometry(0.1, 0.13, 1.3, 6),
            color: 0x4a2c1c,
            glow: 0.25,
            at: [Math.cos(angle) * 0.25, 0.4, Math.sin(angle) * 0.25],
            turn: [Math.sin(angle) * 0.7, 0, -Math.cos(angle) * 0.7],
        });
    }

    return { parts, moving: createFlames(color), lightHeight: 1.6 };
};

/** Flames that lick upwards from the origin, a bonfire's at `size` 1. */
export function createFlames(color: number, size = 1): NonNullable<BuiltModel['moving']> {
    const time = uniform(0);
    const object = new THREE.Group();
    for (const [width, height, brightness, hue] of [
        [0.62, 1.9, 0.9, color],
        [0.4, 1.35, 1.3, 0xffc060],
        [0.2, 0.8, 2, 0xfff0c0],
    ] as const) {
        const material = createGlowingMaterial();
        const up = positionGeometry.y.div(height).add(0.5);
        const at = positionGeometry.mul(vec3(1.6, 1.3, 1.6)).sub(vec3(0, time.mul(3.2), 0));
        const lick = mx_noise_float(at).mul(up).mul(0.55);
        material.positionNode = positionGeometry.add(vec3(lick, 0, lick.mul(0.6)));
        material.colorNode = mix(tint(hue), tint(0xff3a10), up);
        material.opacityNode = float(1).sub(up).pow(0.7).mul(brightness);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(width, height, 12, 8, true), material);
        flame.position.y = height / 2 + 0.2;
        flame.renderOrder = 3;
        object.add(flame);
    }
    object.scale.setScalar(size);
    return { object, update: (clock) => (time.value = clock) };
}

export const log: BuildModel = ({ color }, random) => ({
    parts: [
        {
            shape: new THREE.CylinderGeometry(0.34, 0.38, 1.9, 8),
            color,
            at: [0, 0.34, 0],
            turn: [0, random() * 0.6 - 0.3, Math.PI / 2],
        },
    ],
});

/** With its flat side, and so its door, towards the camera. */
export const tent: BuildModel = ({ color }) => {
    const radius = 2.1;
    const height = 2.5;
    const side = radius * Math.cos(Math.PI / 6);
    const lean = -Math.atan(side / height);
    const door = new THREE.Shape();
    door.moveTo(-0.5, 0);
    door.lineTo(0.5, 0);
    door.lineTo(0, 1.6);
    const turn = [0, Math.PI / 6, 0] as const;
    return {
        parts: [
            {
                shape: new THREE.ConeGeometry(radius, height, 6),
                color,
                at: [0, height / 2, 0],
                turn,
            },
            {
                shape: new THREE.ConeGeometry(radius + 0.05, 0.45, 6, 1, true),
                color: 0xe8d8b0,
                at: [0, 0.22, 0],
                turn,
            },
            {
                shape: new THREE.ShapeGeometry(door),
                color: 0xffa648,
                glow: 0.7,
                at: [0, 0.02, side + 0.06],
                turn: [lean, 0, 0],
            },
            {
                shape: new THREE.SphereGeometry(0.14, 6, 4),
                color: 0xffd080,
                glow: 1.5,
                at: [0, height + 0.08, 0],
            },
        ],
    };
};

/** Empty for now. Somebody will surely move in. */
export const stall: BuildModel = ({ color }) => {
    const parts: Part[] = [
        { shape: new THREE.BoxGeometry(2.6, 0.9, 1), color: 0x7a5638, at: [0, 0.45, 0.3] },
        { shape: new THREE.BoxGeometry(2.8, 0.12, 1.2), color: 0xa07a50, at: [0, 0.95, 0.3] },
    ];
    for (const x of [-1.25, 1.25]) {
        for (const z of [-0.8, 0.8]) {
            parts.push({
                shape: new THREE.CylinderGeometry(0.06, 0.06, 2.3, 5),
                color: 0x5a3c26,
                at: [x, 1.15, z],
            });
        }
    }
    for (let i = 0; i < 6; i++) {
        parts.push({
            shape: new THREE.BoxGeometry(0.5, 0.08, 2.1),
            color: i % 2 === 0 ? color : 0xeadcc0,
            at: [-1.25 + i * 0.5, 2.35, 0],
            turn: [0.22, 0, 0],
        });
    }
    return { parts };
};

export const crate: BuildModel = ({ color }, random) => {
    const turn = random() * 1.5;
    return {
        parts: [
            {
                shape: new THREE.BoxGeometry(0.95, 0.9, 0.95),
                color,
                at: [0, 0.45, 0],
                turn: [0, turn, 0],
            },
            {
                shape: new THREE.BoxGeometry(1.03, 0.12, 1.03),
                color: 0x5c3f28,
                at: [0, 0.88, 0],
                turn: [0, turn, 0],
            },
        ],
    };
};

export const lantern: BuildModel = ({ color }) => ({
    parts: [
        { shape: new THREE.CylinderGeometry(0.07, 0.12, 2, 6), color: 0x3c3848, at: [0, 1, 0] },
        { shape: new THREE.CylinderGeometry(0.26, 0.2, 0.1, 6), color: 0x3c3848, at: [0, 1.98, 0] },
        {
            shape: new THREE.CylinderGeometry(0.18, 0.18, 0.4, 6),
            color,
            glow: 2.2,
            at: [0, 2.22, 0],
        },
        { shape: new THREE.ConeGeometry(0.32, 0.28, 6), color: 0x3c3848, at: [0, 2.55, 0] },
    ],
    lightHeight: 2.6,
});

/** A tall torch. Its colour tells where the way next to it leads. */
export const torch: BuildModel = ({ color }, random) => {
    const iron = 0x3a3442;
    const parts: Part[] = [
        { shape: new THREE.CylinderGeometry(0.16, 0.22, 0.16, 6), color: iron, at: [0, 0.08, 0] },
        { shape: new THREE.CylinderGeometry(0.06, 0.08, 1.9, 6), color: iron, at: [0, 0.95, 0] },
        { shape: new THREE.CylinderGeometry(0.28, 0.12, 0.3, 7), color: iron, at: [0, 1.95, 0] },
    ];
    for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * TAU + random();
        const out = i === 0 ? 0 : 0.11;
        parts.push({
            shape: new THREE.ConeGeometry(i === 0 ? 0.17 : 0.12, i === 0 ? 0.8 : 0.5, 5),
            color,
            // Any brighter and it turns white, which hides what the colour means.
            glow: 0.5,
            at: [Math.cos(angle) * out, i === 0 ? 2.45 : 2.3, Math.sin(angle) * out],
        });
    }
    return { parts, lightHeight: 2.4 };
};
