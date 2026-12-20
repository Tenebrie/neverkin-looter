import * as THREE from 'three/webgpu';
import type { Part, BuildModel } from '../modelParts.ts';

export const tree: BuildModel = ({ color }, random) => {
    const size = 0.85 + random() * 0.5;
    const shade = new THREE.Color(color).offsetHSL(
        random() * 0.07 - 0.035,
        0,
        random() * 0.06 - 0.03,
    );
    const parts: Part[] = [
        {
            shape: new THREE.CylinderGeometry(0.16 * size, 0.28 * size, 1.4 * size, 6),
            color: 0x4c3428,
            at: [0, 0.7 * size, 0],
        },
    ];
    for (let i = 0; i < 3; i++) {
        parts.push({
            shape: new THREE.ConeGeometry((1.35 - i * 0.34) * size, 1.5 * size, 7),
            color: shade
                .clone()
                .multiplyScalar(0.75 + i * 0.2)
                .getHex(),
            at: [0, (1.6 + i * 0.85) * size, 0],
            turn: [random() * 0.12 - 0.06, random() * 3, random() * 0.12 - 0.06],
        });
    }
    return { parts };
};

/** Small and glowing. */
export const mushrooms: BuildModel = ({ color }, random) => ({
    parts: Array.from({ length: 5 }, (_, index): Part[] => {
        const angle = index * 2.4 + random();
        const out = 0.15 + index * 0.13;
        const height = 0.2 + random() * 0.35;
        const [x, z] = [Math.cos(angle) * out, Math.sin(angle) * out];
        return [
            {
                shape: new THREE.CylinderGeometry(0.035, 0.05, height, 5),
                color: 0xd8e8e0,
                glow: 0.2,
                at: [x, height / 2, z],
            },
            {
                shape: new THREE.SphereGeometry(
                    0.1 + random() * 0.08,
                    7,
                    4,
                    0,
                    Math.PI * 2,
                    0,
                    Math.PI / 2,
                ),
                color,
                glow: 1.1,
                at: [x, height - 0.02, z],
            },
        ];
    }).flat(),
    lightHeight: 0.8,
});
