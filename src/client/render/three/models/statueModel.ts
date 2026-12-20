import * as THREE from 'three/webgpu';
import type { Part, BuildModel } from '../modelParts.ts';

function heartShape(): THREE.BufferGeometry {
    const heart = new THREE.Shape();
    heart.moveTo(0, -0.5);
    heart.bezierCurveTo(-0.9, 0.1, -0.55, 0.75, 0, 0.3);
    heart.bezierCurveTo(0.55, 0.75, 0.9, 0.1, 0, -0.5);
    const shape = new THREE.ExtrudeGeometry(heart, {
        depth: 0.14,
        bevelSize: 0.06,
        bevelThickness: 0.06,
        bevelSegments: 2,
        curveSegments: 8,
    });
    return shape.center();
}

/** Two heroes who finally found the hug zone. */
export const statue: BuildModel = ({ color }) => {
    const stone = [0xb9aebf, 0xa79cb4] as const;
    const parts: Part[] = [
        { shape: new THREE.CylinderGeometry(1.35, 1.5, 0.4, 10), color: 0x5d5670, at: [0, 0.2, 0] },
        {
            shape: new THREE.CylinderGeometry(1.15, 1.25, 0.25, 10),
            color: 0x756d8a,
            at: [0, 0.5, 0],
        },
    ];
    for (const [i, side] of [-1, 1].entries()) {
        const tone = stone[i] ?? stone[0];
        parts.push({
            shape: new THREE.CapsuleGeometry(0.42, 1, 5, 12),
            color: tone,
            at: [side * 0.43, 1.5 + i * 0.12, 0],
            turn: [0, 0, side * 0.14],
            scale: i === 0 ? 1 : 1.1,
        });
        // An arm around the other one's back, in front and behind.
        for (const z of [-1, 1]) {
            parts.push({
                shape: new THREE.CapsuleGeometry(0.11, 0.75, 3, 7),
                color: tone,
                at: [side * 0.02, 1.62 + i * 0.22, z * 0.46],
                turn: [z * 0.1, z * side * 0.28, Math.PI / 2 + side * 0.16],
            });
        }
    }

    const material = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.3,
    });
    const object = new THREE.Mesh(heartShape(), material);
    return {
        parts,
        moving: {
            object,
            update(clock) {
                object.position.y = 3.15 + Math.sin(clock * 1.6) * 0.12;
                object.rotation.y = Math.sin(clock * 0.8) * 0.7;
                // Two quick beats, then a rest.
                const beat = clock % 1.4;
                const pulse = Math.exp(-beat * 9) + 0.7 * Math.exp(-Math.abs(beat - 0.28) * 14);
                object.scale.setScalar(0.62 + pulse * 0.07);
            },
        },
        lightHeight: 3.2,
    };
};
