import * as THREE from 'three/webgpu';
import type { WornModel } from '../renderer.ts';
import type { Paint } from './loftShapes.ts';
import {
    createLoft,
    createUpright,
    mergeShapes,
    mute,
    paintShape,
    placeShape,
    ramp,
} from './loftShapes.ts';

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
 * Wide-brimmed, patched and bent at the tip. Made for a head of 0.3 around, with the brim at the
 * anchor, and scaled to whoever wears it.
 */
const pointedHat: BuildWorn = ({ color }, createMaterial) => {
    const [felt, dark] = [mute(color, 0.75, 1.35), mute(color, 0.7, 0.8)];
    const [ribbon, patch] = [new THREE.Color(0xa8803e), new THREE.Color(0x7a4a5c)];
    const paint = new THREE.Color();
    const brim = createUpright(
        [
            [-0.03, 0.02, 0.6, 0.62, 0.62],
            [0.015, 0.02, 0.62, 0.64, 0.64],
            [0.045, 0, 0.32, 0.33, 0.33],
        ],
        13,
        { start: -0.06, end: 0 },
    );
    const crown = createLoft(
        [
            { at: [0, 0.03, 0], size: [0.32, 0.32] },
            { at: [-0.01, 0.17, 0.005], size: [0.265, 0.27] },
            { at: [-0.03, 0.33, 0.01], size: [0.2, 0.205] },
            { at: [-0.09, 0.48, 0.03], size: [0.145, 0.15] },
            { at: [-0.2, 0.58, 0.07], size: [0.1, 0.105] },
            { at: [-0.33, 0.58, 0.12], size: [0.06, 0.062] },
        ],
        { up: [1, 0, 0], sides: 9, start: 0, end: 0.13 },
    );
    const band = createUpright(
        [
            [0.045, 0, 0.332, 0.332, 0.332],
            [0.135, -0.008, 0.298, 0.298, 0.302],
        ],
        9,
        { start: 0, end: 0 },
    );
    const mend = placeShape(
        createLoft(
            [
                { at: [0, 0, 0], size: [0.085, 0.075] },
                { at: [0.025, 0, 0], size: [0.08, 0.07] },
            ],
            { angles: [0.7, 2.4, 3.9, 5.4], start: 0, end: 0 },
        ),
        [0.12, 0.27, 0.195],
        [0, -1.02, 0.36],
    );
    const paintFelt: Paint = (corner, normal) =>
        paint
            .copy(dark)
            .lerp(felt, ramp(normal.y, -0.5, 0.7))
            // Darker where the crown meets the brim.
            .multiplyScalar(
                1 -
                    0.35 *
                        ramp(Math.hypot(corner.x, corner.z), 0.5, 0.34) *
                        ramp(corner.y, 0.12, 0.05),
            );
    const plain =
        (tone: THREE.Color): Paint =>
        (_corner, normal) =>
            paint.copy(tone).multiplyScalar(0.85 + 0.2 * normal.y);
    const material = createMaterial(0xffffff);
    material.vertexColors = true;
    const shape = mergeShapes([
        paintShape(brim, paintFelt, 0.06),
        paintShape(crown, paintFelt, 0.07),
        paintShape(band, plain(ribbon)),
        paintShape(mend, plain(patch)),
    ]);
    const object = new THREE.Group();
    object.add(new THREE.Mesh(shape, material));
    return { object, materials: [material] };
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

/** An actor that can be dressed: what it wears, and every material that lights up with it. */
export interface Dressed {
    anchors?: Partial<Record<Anchor, THREE.Object3D>>;
    materials: readonly THREE.MeshStandardNodeMaterial[];
    worn: BuiltWorn[];
    lit: readonly THREE.MeshStandardNodeMaterial[];
}

/** Puts on what is worn, after taking off what was. */
export function dressActor(
    model: Dressed,
    worn: readonly WornModel[],
    createMaterial: CreateMaterial,
): void {
    for (const { object } of model.worn) {
        object.removeFromParent();
        object.traverse((child) => {
            if (child instanceof THREE.Mesh) (child.geometry as THREE.BufferGeometry).dispose();
        });
    }
    model.worn = worn.flatMap((wornModel) => {
        const { anchor, build } = wornModels[wornModel.name];
        const place = model.anchors?.[anchor];
        if (!place) return [];
        const built = build(wornModel, createMaterial);
        built.object.traverse((child) => (child.castShadow = child.receiveShadow = true));
        place.add(built.object);
        return [built];
    });
    model.lit = [...model.materials, ...model.worn.flatMap(({ materials }) => materials)];
}
