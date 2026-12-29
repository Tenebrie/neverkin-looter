import * as THREE from 'three/webgpu';
import { addSharedShine } from '../sharedShine.ts';
import { attribute } from 'three/tsl';
import type { Paint } from '../loftShapes.ts';
import { createLoft, mergeShapes, paintShape } from '../loftShapes.ts';
import type { Place } from './monsterShapes.ts';

// What the workers of the harbour have in common: painted shapes that move on bones, drawn as two
// meshes whatever the number of parts, as in `ratModel.ts`, and a pace to walk by.

/** A painted shape, in the space of the bone that moves it. */
export interface BonePart<Bone extends string> {
    bone: Bone;
    shape: THREE.BufferGeometry;
    /** Bends with another bone too, such as a skirt with its hem: how much of a corner that has, from 0 to 1. */
    bends?: { with: Bone; share: (corner: THREE.Vector3) => number };
}

/** Where a bone is in its parent, or in the figure if it has none. */
export interface BoneSpot<Bone extends string> {
    at: Place;
    parent?: Bone;
    turn?: THREE.Quaternion;
}

/** Colours a shape. `shine` is how brightly it glows in its own colour. */
export function finishShape(
    shape: THREE.BufferGeometry,
    paint: Paint,
    shine = 0,
    vary?: number,
): THREE.BufferGeometry {
    paintShape(shape, paint, vary);
    const { count } = shape.getAttribute('position');
    shape.setAttribute('shine', new THREE.BufferAttribute(new Float32Array(count).fill(shine), 1));
    return shape;
}

/**
 * Colours a loft by its rings, as stripes: `paint` also gets which gap between two rings a face is
 * in. `sides` is how many corners its rings have.
 */
export function finishStripes(
    shape: THREE.BufferGeometry,
    sides: number,
    paint: (ring: number, ...at: Parameters<Paint>) => THREE.Color,
): THREE.BufferGeometry {
    // Its faces come ring by ring, two triangles to a side, and are painted in that order.
    let corner = 0;
    return finishShape(shape, (...at) => paint(Math.floor(corner++ / 3 / (sides * 2)), ...at));
}

/** A small faceted lump, such as an eye, a nose or a bobble. */
export function createLump([x, y, z]: Place, radius: number, sides = 5): THREE.BufferGeometry {
    const ring = (height: number) => ({
        at: [x, y + height, z] as const,
        size: [radius, radius] as const,
    });
    return createLoft([ring(-radius * 0.45), ring(radius * 0.45)], {
        up: [1, 0, 0],
        sides,
        start: radius * 0.5,
        end: radius * 0.5,
    });
}

/** The one material of a worker: its painted colours, of which some shine. */
export function createPaintedMaterial(
    createMaterial: (color: number) => THREE.MeshStandardNodeMaterial,
): THREE.MeshStandardNodeMaterial {
    const material = createMaterial(0xffffff);
    material.vertexColors = true;
    addSharedShine(material, 'dock rig', () =>
        attribute<'vec3'>('color', 'vec3').mul(attribute<'float'>('shine', 'float')),
    );
    return material;
}

/** Bones by name, each where it rests. A parent comes before its children. */
export function createBones<Bone extends string>(
    figure: THREE.Object3D,
    spots: Record<Bone, BoneSpot<Bone>>,
): Record<Bone, THREE.Bone> {
    const bones = {} as Record<Bone, THREE.Bone>;
    for (const [name, { at, parent, turn }] of Object.entries(spots) as [Bone, BoneSpot<Bone>][]) {
        const bone = new THREE.Bone();
        bone.name = name;
        bone.position.set(...at);
        if (turn) bone.quaternion.copy(turn);
        (parent ? bones[parent] : figure).add(bone);
        bones[name] = bone;
    }
    return bones;
}

/** Joins parts where their bones rest, to bend with them. Build it once, as it takes a while. */
export function joinParts<Bone extends string>(
    parts: readonly BonePart<Bone>[],
    spots: Record<Bone, BoneSpot<Bone>>,
): THREE.BufferGeometry {
    const root = new THREE.Group();
    const bones = createBones(root, spots);
    const names = Object.keys(spots);
    root.updateMatrixWorld(true);
    const at = new THREE.Vector3();
    return mergeShapes(
        parts.map(({ bone, shape, bends }) => {
            const position = shape.getAttribute('position');
            const { count } = position;
            const index = new Uint16Array(count * 4);
            const weight = new Float32Array(count * 4);
            for (let corner = 0; corner < count; corner++) {
                const share = bends?.share(at.fromBufferAttribute(position, corner)) ?? 0;
                index.set([names.indexOf(bone), names.indexOf(bends?.with ?? bone)], corner * 4);
                weight.set([1 - share, share], corner * 4);
            }
            shape.applyMatrix4(bones[bone].matrixWorld);
            shape.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
            shape.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
            return shape;
        }),
    );
}

/** Draws joined shapes in the figure, on its bones, while they all still rest. */
export function addSkins(
    figure: THREE.Object3D,
    bones: Record<string, THREE.Bone>,
    material: THREE.Material,
    skins: readonly { shape: THREE.BufferGeometry; castsShadow: boolean }[],
): void {
    let root = figure;
    while (root.parent) root = root.parent;
    root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(Object.values(bones));
    for (const { shape, castsShadow } of skins) {
        // Its own copy, which goes when the actor does.
        const mesh = new THREE.SkinnedMesh(shape.clone(), material);
        // See `createActorModel`.
        mesh.userData.castsShadow = castsShadow;
        figure.add(mesh);
        mesh.updateMatrixWorld(true);
        mesh.bind(skeleton);
    }
}

export const smooth = (part: number) => part * part * (3 - 2 * part);
export const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const mix = (from: number, to: number, part: number) => from + (to - from) * part;

/** How a body gets about, from where it is each time. */
export interface Walk {
    /** Where it is in its stride, in radians. */
    phase: number;
    /** How much it walks rather than stands, smoothed, from 0 to 1. */
    gait: number;
    /** How long it has stood still. */
    still: number;
}

/** Follows a body as it walks. `stride` is the ground that two steps cover. */
export function followWalk(body: THREE.Object3D, stride: number): (step: number) => Walk {
    let last: { x: number; z: number } | undefined;
    const walk: Walk = { phase: Math.random() * Math.PI * 2, gait: 0, still: 0 };
    return (step) => {
        const { x, z } = body.position;
        const gone = Math.hypot(x - (last?.x ?? x), z - (last?.z ?? z));
        last = { x, z };
        if (step <= 0) return walk;
        const speed = gone / step;
        // Further than anyone can run means that it was put somewhere else.
        const isWalking = speed > 0.3 && speed < 60;
        if (isWalking) walk.phase += (gone / stride) * Math.PI * 2;
        walk.gait +=
            ((isWalking ? Math.min(1, speed / 1.5) : 0) - walk.gait) * (1 - Math.exp(-step * 10));
        walk.still = isWalking ? 0 : walk.still + step;
        return walk;
    };
}
