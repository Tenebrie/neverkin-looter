import * as THREE from 'three/webgpu';
import type { BuildModel, Part } from '../modelParts.ts';

const WOOD = 0x6b4024;
const GOLD = 0xe0a83a;

/** A domed chest with gold bands and a gem in its lock, facing the camera. */
export const chest: BuildModel = ({ color }) => {
    const across: [number, number, number] = [0, 0, Math.PI / 2];
    const parts: Part[] = [
        { shape: new THREE.BoxGeometry(1.1, 0.55, 0.7), color: WOOD, at: [0, 0.275, 0] },
        {
            shape: new THREE.CylinderGeometry(0.35, 0.35, 1.1, 16),
            color: 0x7d4c2b,
            at: [0, 0.55, 0],
            turn: across,
        },
        { shape: new THREE.BoxGeometry(1.16, 0.06, 0.74), color: GOLD, at: [0, 0.04, 0] },
        { shape: new THREE.BoxGeometry(0.18, 0.22, 0.06), color: GOLD, at: [0, 0.52, 0.37] },
        { shape: new THREE.OctahedronGeometry(0.075), color, glow: 1.6, at: [0, 0.52, 0.42] },
    ];
    for (const x of [-0.4, 0.4]) {
        parts.push(
            { shape: new THREE.BoxGeometry(0.08, 0.56, 0.72), color: GOLD, at: [x, 0.28, 0] },
            {
                shape: new THREE.CylinderGeometry(0.365, 0.365, 0.08, 16),
                color: GOLD,
                at: [x, 0.55, 0],
                turn: across,
            },
        );
    }
    return { parts, lightHeight: 1.2 };
};
