import * as THREE from 'three/webgpu';
import { attribute, uniform } from 'three/tsl';
import type { CreateShape } from '../actorModels.ts';
import type { Paint } from '../loftShapes.ts';
import { mergeShapes, paintShape } from '../loftShapes.ts';

// A monster whose parts move on bones, drawn as one or two meshes with one painted material.

export type Three = readonly [number, number, number];

/** How brightly a shape shines in its own colour, always and with each beat of the monster's glow. */
interface Shine {
    steady?: number;
    beating?: number;
}

/** Paints a shape, and says how it shines. Every part needs both, so that they can be joined. */
export function paintPart(
    shape: THREE.BufferGeometry,
    paint: Paint,
    { steady = 0, beating = 0 }: Shine = {},
    vary?: number,
): THREE.BufferGeometry {
    paintShape(shape, paint, vary);
    const { count } = shape.getAttribute('position');
    const values = new Float32Array(count * 2);
    for (let corner = 0; corner < count; corner++) values.set([steady, beating], corner * 2);
    return shape.setAttribute('shine', new THREE.BufferAttribute(values, 2));
}

/** The material of all of it. `beat` is how bright the beating parts are now. */
export function createPaintedMaterial(createMaterial: Parameters<CreateShape>[2]) {
    const material = createMaterial(0xffffff);
    material.vertexColors = true;
    const beat = uniform(1);
    const shine = attribute<'vec2'>('shine', 'vec2');
    const own = attribute<'vec3'>('color', 'vec3').mul(shine.x.add(shine.y.mul(beat)));
    // On top of how the fixed lights reach it, see `createActorModel`.
    const lit = material.emissiveNode as THREE.Node<'vec3'> | null;
    material.emissiveNode = lit ? own.add(lit) : own;
    return { material, beat };
}

/** Which two bones hold a corner, and how much of it the second one has. */
type Hold = (corner: THREE.Vector3) => readonly [THREE.Bone, THREE.Bone, number];

/** The bones of a figure, and the shapes that hang from them. */
export function createBoneSkin(figure: THREE.Object3D, material: THREE.Material) {
    const bones: THREE.Bone[] = [];
    const joint = (at: Three = [0, 0, 0], parent: THREE.Object3D = figure) => {
        const bone = new THREE.Bone();
        bone.position.set(...at);
        parent.add(bone);
        bones.push(bone);
        return bone;
    };
    /** A part that bends with two bones at every corner. Its shape is in the space of the figure. */
    const bend = (shape: THREE.BufferGeometry, hold: Hold) => {
        const position = shape.getAttribute('position');
        const index = new Uint16Array(position.count * 4);
        const weight = new Float32Array(position.count * 4);
        const corner = new THREE.Vector3();
        for (let at = 0; at < position.count; at++) {
            const [one, other, part] = hold(corner.fromBufferAttribute(position, at));
            index.set([bones.indexOf(one), bones.indexOf(other)], at * 4);
            weight.set([1 - part, part], at * 4);
        }
        shape.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
        shape.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
        return shape;
    };
    /** A stiff part on one bone, in the space of that bone. */
    const fasten = (shape: THREE.BufferGeometry, bone: THREE.Bone) => {
        figure.updateWorldMatrix(true, true);
        const toFigure = figure.matrixWorld.clone().invert().multiply(bone.matrixWorld);
        return bend(shape.applyMatrix4(toFigure), () => [bone, bone, 0]);
    };
    /**
     * Draws the parts as one mesh each, on the bones as they are now. `extent` is where the figure is
     * to be clicked, and `reach` how far from its middle a part of it can ever get.
     */
    const draw = (
        meshes: readonly { parts: THREE.BufferGeometry[]; castsShadow: boolean }[],
        extent: THREE.Box3,
        reach: number,
    ) => {
        figure.updateWorldMatrix(true, true);
        const skeleton = new THREE.Skeleton(bones);
        for (const { parts, castsShadow } of meshes) {
            const mesh = new THREE.SkinnedMesh(mergeShapes(parts), material);
            mesh.geometry.boundingBox = extent.clone();
            mesh.boundingSphere = new THREE.Sphere(extent.getCenter(new THREE.Vector3()), reach);
            // See `createActorModel`.
            mesh.userData.castsShadow = castsShadow;
            figure.add(mesh);
            mesh.updateMatrixWorld(true);
            mesh.bind(skeleton);
        }
    };
    return { joint, bend, fasten, draw };
}

const [ahead, across, over] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const basis = new THREE.Matrix4();

/** Turns a bone so that its x runs along `along`, and its y as near to `up` as that allows. */
export function aimBone(bone: THREE.Object3D, along: THREE.Vector3, up: THREE.Vector3): void {
    ahead.copy(along).normalize();
    across.crossVectors(ahead, up);
    if (across.lengthSq() < 1e-8) across.set(ahead.z, 0, -ahead.x);
    if (across.lengthSq() < 1e-8) across.set(0, 0, 1);
    across.normalize();
    over.crossVectors(across, ahead);
    bone.quaternion.setFromRotationMatrix(basis.makeBasis(ahead, over, across));
}

const [chord, side, knee, shin] = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
];

/** Bends a leg of two bones, each with its shape along x, from its hip to its foot, knee to `pole`. */
export function bendLeg(
    [thigh, calf]: readonly [THREE.Bone, THREE.Bone],
    [upper, lower]: readonly [number, number],
    hip: THREE.Vector3,
    foot: THREE.Vector3,
    pole: THREE.Vector3,
): void {
    chord.subVectors(foot, hip);
    const length = Math.min(chord.length(), (upper + lower) * 0.999);
    chord.normalize();
    side.copy(pole).addScaledVector(chord, -pole.dot(chord)).normalize();
    const along = (upper ** 2 - lower ** 2 + length ** 2) / (2 * length);
    const out = Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
    knee.copy(hip).addScaledVector(chord, along).addScaledVector(side, out);
    thigh.position.copy(hip);
    aimBone(thigh, shin.subVectors(knee, hip), side);
    calf.position.copy(knee);
    aimBone(calf, shin.subVectors(foot, knee), side);
}

const [middle, control, spot, before] = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
];

/** A point on the curve from `from` to `to` that is pulled towards `control`. */
function curveAt(
    from: THREE.Vector3,
    to: THREE.Vector3,
    part: number,
    out: THREE.Vector3,
): THREE.Vector3 {
    const rest = 1 - part;
    return out
        .copy(from)
        .multiplyScalar(rest * rest)
        .addScaledVector(control, 2 * rest * part)
        .addScaledVector(to, part * part);
}

/**
 * Lays a boneless arm of this length in one soft curve between its ends, its slack towards `pole`.
 * Its bones are spread evenly along it, each with its shape along x. It stretches if it has to.
 */
export function curveArm(
    bones: readonly THREE.Bone[],
    length: number,
    from: THREE.Vector3,
    to: THREE.Vector3,
    pole: THREE.Vector3,
): void {
    chord.subVectors(to, from);
    middle.copy(from).addScaledVector(chord, 0.5);
    side.copy(pole).addScaledVector(chord, -pole.dot(chord) / Math.max(1e-6, chord.lengthSq()));
    side.normalize();
    let [low, high] = [0, length];
    for (let round = 0; round < 9; round++) {
        const bulge = (low + high) / 2;
        control.copy(middle).addScaledVector(side, bulge);
        before.copy(from);
        let sum = 0;
        for (let step = 1; step <= 6; step++) {
            sum += curveAt(from, to, step / 6, spot).distanceTo(before);
            before.copy(spot);
        }
        if (sum > length) high = bulge;
        else low = bulge;
    }
    bones.forEach((bone, index) => {
        const part = index / (bones.length - 1);
        curveAt(from, to, part, bone.position);
        // The way the curve runs there.
        shin.subVectors(control, from).multiplyScalar(1 - part);
        shin.addScaledVector(spot.subVectors(to, control), part);
        aimBone(bone, shin, side);
    });
}
