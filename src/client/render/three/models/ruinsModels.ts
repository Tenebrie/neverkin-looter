import * as THREE from 'three/webgpu';
import type { Part, BuildModel } from '../modelParts.ts';

export const pillar: BuildModel = ({ color }, random) => {
    // Some have broken off.
    const height = random() < 0.3 ? 1.1 + random() * 0.7 : 3;
    const dark = new THREE.Color(color).multiplyScalar(0.6).getHex();
    return {
        parts: [
            {
                shape: new THREE.CylinderGeometry(0.95, 1.02, 0.35, 8),
                color: dark,
                at: [0, 0.17, 0],
            },
            {
                shape: new THREE.CylinderGeometry(0.66, 0.76, height, 8),
                color,
                at: [0, height / 2, 0],
                turn: [0, random(), 0],
            },
            ...(height === 3
                ? [
                      {
                          shape: new THREE.CylinderGeometry(0.95, 0.7, 0.4, 8),
                          color: dark,
                          at: [0, 3, 0],
                      } as const,
                  ]
                : []),
        ],
    };
};

export const crystal: BuildModel = ({ color }, random) => ({
    parts: Array.from({ length: 5 }, (_, index): Part => {
        const size = index === 0 ? 1 : 0.35 + random() * 0.35;
        const angle = index * 1.7 + random();
        const out = index === 0 ? 0 : 0.38;
        return {
            shape: new THREE.OctahedronGeometry(0.36),
            color,
            glow: index === 0 ? 0.9 : 0.6,
            at: [Math.cos(angle) * out, 0.75 * size, Math.sin(angle) * out],
            turn: [Math.sin(angle) * 0.5 * (index === 0 ? 0.2 : 1), angle, -Math.cos(angle) * 0.4],
            scale: [size, size * 2.6, size],
        };
    }),
    lightHeight: 1.6,
});

export const rubble: BuildModel = ({ color }, random) => ({
    parts: Array.from({ length: 6 }, (): Part => {
        const size = 0.1 + random() * 0.2;
        return {
            shape: new THREE.DodecahedronGeometry(size),
            color,
            at: [random() * 1.8 - 0.9, size * 0.5, random() * 1.8 - 0.9],
            turn: [random() * 3, random() * 3, 0],
        };
    }),
});
