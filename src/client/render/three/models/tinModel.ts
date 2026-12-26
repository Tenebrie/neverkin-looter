import * as THREE from 'three/webgpu';
import type { BuildModel } from '../modelParts.ts';
import { createTinShape } from '../tinShape.ts';

const HEIGHT = 0.52;

/** Both are the same for every tin, and stay for the next one, as preparing a shader is slow. */
let tinMaterial: THREE.Material | undefined;
const haloMaterials = new Map<number, THREE.Material>();

function getHaloMaterial(color: number): THREE.Material {
    const known =
        haloMaterials.get(color) ??
        new THREE.MeshBasicMaterial({
            ...{ color, transparent: true, opacity: 0.5, depthWrite: false },
            blending: THREE.AdditiveBlending,
        });
    haloMaterials.set(color, known);
    return known;
}

/** A tin that somebody could take. It bobs and turns in a ring of light, so that nobody takes it for scenery. */
export const tin: BuildModel = ({ color }) => {
    tinMaterial ??= new THREE.MeshStandardMaterial({
        ...{ vertexColors: true, metalness: 0.3, roughness: 0.45 },
        ...{ emissive: 0xffffff, emissiveIntensity: 0.06 },
    });
    const object = new THREE.Group();
    const can = new THREE.Mesh(createTinShape(HEIGHT), tinMaterial);
    can.castShadow = true;
    const material = getHaloMaterial(color);
    const [ring, disc] = [
        new THREE.Mesh(new THREE.RingGeometry(0.46, 0.54, 24), material),
        new THREE.Mesh(new THREE.CircleGeometry(0.3, 16), material),
    ];
    for (const flat of [ring, disc]) {
        flat.rotation.x = -Math.PI / 2;
        flat.position.y = 0.05;
        flat.renderOrder = 4;
    }
    object.add(can, ring, disc);
    return {
        moving: {
            object,
            update(clock) {
                can.position.y = 0.12 + Math.sin(clock * 3.2) * 0.05;
                can.rotation.set(0.22, clock * 1.6, 0.1);
                const pulse = (clock * 0.8) % 1;
                ring.scale.setScalar(0.75 + 0.5 * pulse);
                disc.scale.setScalar(1 + 0.12 * Math.sin(clock * 3.2));
            },
        },
    };
};
