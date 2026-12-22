import * as THREE from 'three/webgpu';
import type { BuildModel, Part } from '../modelParts.ts';

const TAU = Math.PI * 2;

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
