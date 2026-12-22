import * as THREE from 'three/webgpu';
import { attribute, color, uniform } from 'three/tsl';
import { mergeShapes } from '../loftShapes.ts';
import type { Place } from './monsterShapes.ts';

// A monster whose parts move on bones, drawn as few meshes that bend with them, as the rat is, see
// `ratModel.ts`. All its shapes are made where they are while it stands still, in one space.

/** Where each bone turns, in the space of the whole figure, and which bone it hangs on, if any. */
export type BoneSpots<Bone extends string> = Record<Bone, { at: Place; on?: Bone }>;

/** A shape, and the bone that moves it. */
export type BoneShape<Bone extends string> = readonly [Bone, THREE.BufferGeometry];

/** Joins shapes into one that bends with its bones. */
export function joinToBones<Bone extends string>(
    spots: BoneSpots<Bone>,
    shapes: readonly BoneShape<Bone>[],
): THREE.BufferGeometry {
    const names = Object.keys(spots);
    return mergeShapes(
        shapes.map(([bone, shape]) => {
            const { count } = shape.getAttribute('position');
            const index = new Uint16Array(count * 4);
            const weight = new Float32Array(count * 4);
            for (let corner = 0; corner < count; corner++) {
                index[corner * 4] = names.indexOf(bone);
                weight[corner * 4] = 1;
            }
            shape.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
            shape.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
            return shape;
        }),
    );
}

/**
 * Puts a figure on its bones. `solid` casts a shadow, and `thin` is too thin for one worth the cost.
 * Both are copied, so that the body can let go of them.
 */
export function createBoneFigure<Bone extends string>(
    spots: BoneSpots<Bone>,
    { solid, thin }: { solid: THREE.BufferGeometry; thin: THREE.BufferGeometry },
    material: THREE.Material,
): { figure: THREE.Group; bones: Record<Bone, THREE.Bone> } {
    const figure = new THREE.Group();
    const names = Object.keys(spots) as Bone[];
    const bones = Object.fromEntries(names.map((name) => [name, new THREE.Bone()])) as Record<
        Bone,
        THREE.Bone
    >;
    for (const name of names) {
        const { at, on } = spots[name];
        bones[name].position.set(...at);
        if (on) bones[name].position.sub(new THREE.Vector3(...spots[on].at));
        (on ? bones[on] : figure).add(bones[name]);
    }
    figure.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(names.map((name) => bones[name]));
    for (const [shape, castsShadow] of [
        [solid, true],
        [thin, false],
    ] as const) {
        const mesh = new THREE.SkinnedMesh(shape.clone(), material);
        // See `createActorModel`.
        mesh.userData.castsShadow = castsShadow;
        figure.add(mesh);
        mesh.updateMatrixWorld(true);
        mesh.bind(skeleton);
    }
    return { figure, bones };
}

/**
 * Makes a material take the colours painted on its shapes, and glow where they have a `shine`.
 * Returns how strongly, to change it as it moves.
 */
export function addShine(material: THREE.MeshStandardNodeMaterial, hex: number) {
    material.vertexColors = true;
    const strength = uniform(1);
    const shine = attribute<'float'>('shine', 'float').mul(color(hex)).mul(strength);
    // On top of how the fixed lights reach it, see `createActorModel`.
    const lit = material.emissiveNode as THREE.Node<'vec3'> | null;
    material.emissiveNode = lit ? shine.add(lit) : shine;
    return strength;
}

/** How fast a body gets about, and how far along its stride it is, from where it is each time. */
export function createPace(stride: number) {
    let last: { x: number; z: number } | undefined;
    const pace = { speed: 0, phase: 0 };
    return ({ x, z }: THREE.Vector3, step: number) => {
        const moved = Math.hypot(x - (last?.x ?? x), z - (last?.z ?? z));
        last = { x, z };
        if (step <= 0) return pace;
        // Further than anyone can run means that it was put somewhere else.
        const speed = moved / step > 0.3 && moved / step < 60 ? moved / step : 0;
        pace.speed += (speed - pace.speed) * (1 - Math.exp(-step * 10));
        pace.phase = (pace.phase + ((speed * step) / stride) * Math.PI * 2) % (Math.PI * 2);
        return pace;
    };
}
