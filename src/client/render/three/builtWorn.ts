import * as THREE from 'three/webgpu';
import type { WornModel } from '../renderer.ts';
import { mergeShapes } from './loftShapes.ts';

// What hangs on a body, such as hats and weapons, as `wornModels.ts` puts it there.

export interface BuiltWorn {
    object: THREE.Object3D;
    materials: readonly THREE.MeshStandardNodeMaterial[];
}

export type CreateMaterial = (color: number) => THREE.MeshStandardNodeMaterial;
export type BuildWorn = (model: WornModel, createMaterial: CreateMaterial) => BuiltWorn;

/** One painted shape, and what of it shines by itself. */
export function buildPainted(
    createMaterial: CreateMaterial,
    shapes: readonly THREE.BufferGeometry[],
    shine: readonly THREE.BufferGeometry[],
): BuiltWorn {
    const material = createMaterial(0xffffff);
    material.vertexColors = true;
    const object = new THREE.Group();
    object.add(new THREE.Mesh(mergeShapes(shapes), material));
    if (shine.length > 0) {
        const bright = new THREE.MeshBasicNodeMaterial({ vertexColors: true });
        object.add(new THREE.Mesh(mergeShapes(shine), bright));
    }
    return { object, materials: [material] };
}
