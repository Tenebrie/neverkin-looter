import * as THREE from 'three/webgpu';
import { attribute } from 'three/tsl';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ModelFiles } from './modelFiles.ts';
import type { LightMap } from './lightMap.ts';
import type { StillModel } from '../renderer.ts';

type Three = readonly [number, number, number];

/** A coloured shape. Whatever stands still consists of these, merged so that it is drawn all at once. */
export interface Part {
    shape: THREE.BufferGeometry;
    color: number;
    /** How strongly it shines by itself. */
    glow?: number;
    at?: Three;
    turn?: Three;
    scale?: number | Three;
    /** Its colours come with the shape, in its `color` attribute, and its shine in `glow`. */
    painted?: boolean;
}

/** A model of something that stands still, ready to be put somewhere. */
export interface BuiltModel {
    parts?: Part[];
    /** What moves, if anything. */
    moving?: { object: THREE.Object3D; update: (clock: number) => void };
    /** The height its light shines from. */
    lightHeight?: number;
    /** A rectangle around it, where the ground isn't drawn, because this takes its place. */
    replacesFloor?: { width: number; depth: number };
}

/** What building a model may need, besides the model. */
export interface BuildContext {
    files: ModelFiles;
    light: LightMap;
}

/** `random` returns numbers from 0 to 1, the same ones for the same place. */
export type BuildModel<Model extends StillModel = StillModel> = (
    model: Model,
    random: () => number,
    context: BuildContext,
) => BuiltModel;

/** For everything that is merged, so there is only one shader to prepare. */
export function createPartsMaterial(light: LightMap): THREE.Material {
    const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85 });
    const color = attribute<'vec3'>('color', 'vec3');
    material.emissiveNode = color.mul(attribute<'float'>('glow', 'float').add(light.onSurface()));
    return material;
}

export function createMatrix({
    at = [0, 0, 0],
    turn = [0, 0, 0],
    scale = 1,
}: Omit<Part, 'shape' | 'color'>) {
    return new THREE.Matrix4().compose(
        new THREE.Vector3(...at),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
        typeof scale === 'number'
            ? new THREE.Vector3(scale, scale, scale)
            : new THREE.Vector3(...scale),
    );
}

/** Merges parts that have been placed in the world. */
export function mergeParts(
    parts: readonly { part: Part; place: THREE.Matrix4 }[],
): THREE.BufferGeometry {
    const color = new THREE.Color();
    const shapes = parts.map(({ part, place }) => {
        // Without shared corners, every face is flat.
        const shape = part.shape.index ? part.shape.toNonIndexed() : part.shape.clone();
        shape.deleteAttribute('uv');
        shape.deleteAttribute('normal');
        shape.applyMatrix4(createMatrix(part).premultiply(place));
        shape.computeVertexNormals();
        if (part.painted) return shape;
        const count = shape.getAttribute('position').count;
        color.set(part.color);
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
        shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const glows = new Float32Array(count).fill(part.glow ?? 0);
        shape.setAttribute('glow', new THREE.BufferAttribute(glows, 1));
        return shape;
    });
    const merged = mergeGeometries(shapes);
    for (const shape of shapes) shape.dispose();
    return merged;
}
