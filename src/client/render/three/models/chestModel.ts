import * as THREE from 'three/webgpu';
import type { ChestModel } from '../../../../sim/models.ts';
import type { BuildModel, Part } from '../modelParts.ts';

const WOOD = 0x6b4024;
const LID = 0x7d4c2b;
const GOLD = 0xe0a83a;
const INSIDE = 0x3a2016;

/** How far the lid leans back when open, in radians. */
const OPEN = 1.75;
/** Where the lid turns: the upper edge at the back. */
const HINGE = { y: 0.55, z: -0.35 };

/** A domed chest with gold bands and a gem in its lock, facing the camera. Its lid can be up. */
export const chest: BuildModel<ChestModel> = ({ color, open = false }) => {
    const parts: Part[] = [
        { shape: new THREE.BoxGeometry(1.1, 0.55, 0.7), color: WOOD, at: [0, 0.275, 0] },
        { shape: new THREE.BoxGeometry(1.16, 0.06, 0.74), color: GOLD, at: [0, 0.04, 0] },
    ];
    for (const x of [-0.4, 0.4])
        parts.push({
            shape: new THREE.BoxGeometry(0.08, 0.56, 0.72),
            color: GOLD,
            at: [x, 0.28, 0],
        });

    // Turned as one around the hinge, so its shapes are put in place before.
    const addToLid = (shape: THREE.BufferGeometry, tone: number, glow?: number) => {
        if (open) {
            shape.translate(0, -HINGE.y, -HINGE.z);
            shape.rotateX(-OPEN);
            shape.translate(0, HINGE.y, HINGE.z);
        }
        parts.push({ shape, color: tone, ...(glow !== undefined && { glow }) });
    };
    // The upper half of a barrel, closed below.
    const dome = (radius: number, length: number, x: number) =>
        new THREE.CylinderGeometry(radius, radius, length, 16, 1, false, 0, Math.PI)
            .rotateZ(Math.PI / 2)
            .translate(x, HINGE.y, 0);
    addToLid(dome(0.35, 1.1, 0), LID);
    for (const x of [-0.4, 0.4]) addToLid(dome(0.365, 0.08, x), GOLD);
    addToLid(new THREE.BoxGeometry(0.18, 0.22, 0.06).translate(0, 0.52, 0.37), GOLD);
    addToLid(new THREE.OctahedronGeometry(0.075).translate(0, 0.52, 0.42), color, open ? 0.2 : 1.6);
    if (open) {
        const lining = new THREE.BoxGeometry(1.08, 0.02, 0.66).translate(0, HINGE.y - 0.005, 0);
        addToLid(lining, INSIDE);
        parts.push({
            shape: new THREE.BoxGeometry(0.96, 0.02, 0.56),
            color: INSIDE,
            at: [0, 0.552, 0],
        });
    }
    return { parts, lightHeight: 1.2 };
};
