import * as THREE from 'three/webgpu';
import type { WornModel } from '../renderer.ts';

/** Places on a body where worn things go. Each actor model has those that make sense for it. */
export type Anchor = 'head' | 'back';

export interface BuiltWorn {
    object: THREE.Object3D;
    materials: readonly THREE.MeshStandardNodeMaterial[];
}

type CreateMaterial = (color: number) => THREE.MeshStandardNodeMaterial;
type BuildWorn = (model: WornModel, createMaterial: CreateMaterial) => BuiltWorn;

const GOLD = 0xffc65a;

function addMesh(
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    at: readonly [number, number, number],
    turnZ = 0,
) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    mesh.rotation.z = turnZ;
    parent.add(mesh);
}

/**
 * Wide-brimmed and bent at the tip. Made for a head of the witch's size, with the brim at the
 * anchor.
 */
const pointedHat: BuildWorn = ({ color }, createMaterial) => {
    const object = new THREE.Group();
    const [felt, gold] = [createMaterial(color), createMaterial(GOLD)];
    addMesh(object, new THREE.CylinderGeometry(0.625, 0.65, 0.05, 24), felt, [0, 0, 0]);
    addMesh(object, new THREE.CylinderGeometry(0.3, 0.32, 0.1, 18), gold, [0, 0.07, 0]);
    addMesh(object, new THREE.CylinderGeometry(0.15, 0.3, 0.4, 18), felt, [-0.03, 0.28, 0], 0.12);
    addMesh(object, new THREE.ConeGeometry(0.15, 0.42, 14), felt, [-0.16, 0.58, 0], 0.75);
    return { object, materials: [felt, gold] };
};

/** A leather pad across the back, with a bag hanging on either side. */
const saddlebags: BuildWorn = ({ color }, createMaterial) => {
    const object = new THREE.Group();
    const leather = createMaterial(color);
    const dark = createMaterial(new THREE.Color(color).multiplyScalar(0.6).getHex());
    const gold = createMaterial(GOLD);
    addMesh(object, new THREE.BoxGeometry(0.5, 0.05, 0.5), leather, [0, 0.01, 0]);
    addMesh(object, new THREE.BoxGeometry(0.07, 0.03, 0.64), dark, [0, 0.04, 0]);
    for (const side of [-1, 1]) {
        addMesh(object, new THREE.BoxGeometry(0.36, 0.3, 0.13), leather, [0, -0.2, side * 0.31]);
        addMesh(object, new THREE.BoxGeometry(0.37, 0.11, 0.14), dark, [0, -0.1, side * 0.315]);
        addMesh(object, new THREE.BoxGeometry(0.05, 0.05, 0.02), gold, [0, -0.14, side * 0.39]);
    }
    return { object, materials: [leather, dark, gold] };
};

/** How to build everything that can be worn, and where on a body it goes. */
export const wornModels: Record<WornModel['name'], { anchor: Anchor; build: BuildWorn }> = {
    pointedHat: { anchor: 'head', build: pointedHat },
    saddlebags: { anchor: 'back', build: saddlebags },
};
