import * as THREE from 'three/webgpu';
import type { Part, BuildModel } from '../modelParts.ts';

const SHARDS = 5;

/** A cracked obelisk with light inside, and shards that circle it. */
export const riftstone: BuildModel = ({ color }) => {
    const stone = 0x3a3350;
    const parts: Part[] = [
        { shape: new THREE.CylinderGeometry(1.5, 1.75, 0.3, 8), color: 0x57506c, at: [0, 0.15, 0] },
        { shape: new THREE.CylinderGeometry(1.1, 1.3, 0.3, 8), color: 0x6a6280, at: [0, 0.42, 0] },
        {
            shape: new THREE.CylinderGeometry(0.2, 0.62, 3.4, 4),
            color: stone,
            at: [0, 2.2, 0],
            turn: [0, Math.PI / 4, 0],
        },
        {
            shape: new THREE.OctahedronGeometry(0.42),
            color,
            glow: 2,
            at: [0, 4.4, 0],
            scale: [0.8, 1.5, 0.8],
        },
    ];
    // Runes, on the sides that the camera can see.
    for (let i = 0; i < 4; i++) {
        const y = 1.1 + i * 0.62;
        const out = 0.5 - i * 0.07;
        parts.push({
            shape: new THREE.BoxGeometry(0.34 - i * 0.05, 0.12, 0.08),
            color,
            glow: 2.2,
            at: [0, y, out],
            turn: [0, 0, i % 2 === 0 ? 0.5 : -0.5],
        });
    }

    const object = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({
        color: stone,
        emissive: color,
        emissiveIntensity: 0.9,
        flatShading: true,
    });
    const shards = Array.from({ length: SHARDS }, (_, i) => {
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.2 + (i % 3) * 0.05), material);
        shard.scale.y = 1.7;
        object.add(shard);
        return shard;
    });
    return {
        parts,
        moving: {
            object,
            update(clock) {
                for (const [i, shard] of shards.entries()) {
                    const angle = clock * 0.7 + (i / SHARDS) * Math.PI * 2;
                    shard.position.set(
                        Math.cos(angle) * 1.35,
                        2.5 + Math.sin(clock * 1.3 + i * 2) * 0.5,
                        Math.sin(angle) * 1.35,
                    );
                    shard.rotation.set(clock * 0.8 + i, clock + i, 0);
                }
            },
        },
        lightHeight: 3,
    };
};
