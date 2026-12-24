import * as THREE from 'three/webgpu';
import { shadeBody } from './shadows.ts';
import type { GarmentName, WeaponName, WornModel, WornView } from '../renderer.ts';
import { getGarments } from './garments/allGarments.ts';
import {
    color,
    createBand,
    createBlock,
    createTube,
    darken,
    paintPlain,
} from './garments/garmentShapes.ts';
import type { Garment } from './personShapes.ts';
import type { HeldWeapons } from './weaponHands.ts';
import type { WeaponShape } from './weapons/weaponParts.ts';
import { weaponModels } from './weaponShapes.ts';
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
export type Anchor = 'head' | 'back' | 'mainHand' | 'offHand';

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
    const [felt, dark] = [mute(color, 0.62, 1.1), mute(color, 0.6, 0.7)];
    const [ribbon, patch] = [new THREE.Color(0xa8803e), new THREE.Color(0x7a4a5c)];
    const paint = new THREE.Color();
    const brim = createUpright(
        [
            // All around the same middle, or else the rings would tilt.
            [-0.03, 0, 0.62, 0.6, 0.62],
            [0.015, 0, 0.64, 0.62, 0.64],
            [0.045, 0, 0.33, 0.33, 0.33],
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

/** One painted shape, and what of it shines by itself. */
function buildPainted(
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

/** How far apart cards lie in a hand of them, in metres, and how far spread they are at rest. */
const FAN = { gap: 0.011, atRest: 0.22 };

/** A weapon, and how it opens up while it is used, if it does. */
function buildWeapon(
    createMaterial: CreateMaterial,
    { body, shine, fan }: WeaponShape,
): BuiltWorn & { open?: (used: number) => void } {
    const built = buildPainted(createMaterial, [body], shine ? [shine] : []);
    if (!fan) return built;
    const cards = fan.cards.map((card, index) => {
        const made = buildPainted(createMaterial, [card.body], card.shine ? [card.shine] : []);
        made.object.position.z = (index - (fan.cards.length - 1) / 2) * FAN.gap;
        built.object.add(made.object);
        return made;
    });
    const open = (used: number) => {
        const spread = FAN.atRest + (1 - FAN.atRest) * used;
        for (const [index, { object }] of cards.entries())
            object.rotation.z = (index / Math.max(1, cards.length - 1) - 0.5) * fan.angle * spread;
    };
    open(0);
    return {
        ...built,
        materials: [...built.materials, ...cards.flatMap((one) => one.materials)],
        open,
    };
}

/** A band of cloth around the head, with a rod wound in copper that has a spark at its tip. */
const headband: BuildWorn = ({ color: hex, trim = 0xa05a34 }, createMaterial) => {
    const [cloth, copper] = [color(hex), color(trim)];
    // Over the head, from one ear to the other. The middle of the head is below the anchor.
    const arch = paintShape(
        createLoft(
            Array.from({ length: 9 }, (_, index) => {
                const around = (index / 8) * Math.PI;
                return {
                    at: [0.03, Math.sin(around) * 0.385 - 0.19, Math.cos(around) * 0.325] as const,
                    size: [0.085, 0.03] as const,
                };
            }),
            { up: [1, 0, 0], sides: 6, start: 0.02, end: 0.02 },
        ),
        paintPlain(cloth),
    );
    const coil = [0.42, 0.52, 0.62, 0.72].map((y) =>
        createBand(y, 0.05, [0.045, 0.045, 0.045], copper, 6),
    );
    const bulb = createTube(
        [
            [0.86, 0, 0.03, 0.03, 0.03],
            [0.92, 0, 0.065, 0.065, 0.065],
            [0.98, 0, 0.04, 0.04, 0.04],
        ],
        7,
        paintPlain(color(0xd8f0ff), 0),
        { start: 0.01, end: 0.02 },
    );
    return buildPainted(
        createMaterial,
        [
            arch,
            createTube(
                [
                    [0.17, 0.03, 0.08, 0.08, 0.08],
                    [0.28, 0.02, 0.055, 0.055, 0.055],
                    [0.38, 0, 0.022, 0.022, 0.022],
                    [0.87, 0, 0.018, 0.018, 0.018],
                ],
                6,
                paintPlain(color(0x4a4a50)),
            ),
            ...coil,
        ],
        [bulb],
    );
};

/** A circlet of moss, with mushrooms for its points. */
const crown: BuildWorn = ({ color: hex, trim = 0xc4b49a }, createMaterial) => {
    const [moss, cap] = [color(hex), color(trim)];
    const mushrooms = Array.from({ length: 9 }, (_, index) => {
        const around = (index / 9) * Math.PI * 2;
        // The tallest at the front.
        const tall = 0.13 + 0.14 * ((1 + Math.cos(around)) / 2) + (index % 2) * 0.04;
        const at = [Math.cos(around) * 0.31, 0.04, Math.sin(around) * 0.31] as const;
        const size = 0.075 + (index % 3) * 0.015;
        return mergeShapes([
            createTube(
                [
                    [0, 0, 0.022, 0.022, 0.022],
                    [tall, 0, 0.017, 0.017, 0.017],
                ],
                5,
                paintPlain(darken(cap, 1.15)),
            ),
            createTube(
                [
                    [tall - 0.015, 0, size, size, size],
                    [tall + 0.03, 0, size * 0.7, size * 0.7, size * 0.7],
                ],
                7,
                paintPlain(index % 2 ? cap : darken(cap, 0.65), 0.6),
                { start: -0.02, end: 0.03 },
            ),
        ]).translate(...at);
    });
    const spores = [0.6, 2.2, 3.9, 5.3].map((around) =>
        createBlock(
            [Math.cos(around) * 0.3, 0.12, Math.sin(around) * 0.34],
            [0.022, 0.022, 0.022],
            color(0xa8f0b0),
            [0.6, around, 0.4],
        ),
    );
    return buildPainted(
        createMaterial,
        [
            createTube(
                [
                    [-0.03, 0, 0.32, 0.33, 0.325],
                    [0.02, 0, 0.355, 0.365, 0.36],
                    [0.08, 0, 0.32, 0.33, 0.325],
                ],
                11,
                paintPlain(moss),
            ),
            ...mushrooms,
        ],
        spores,
    );
};

/**
 * How to build what hangs on a body, and where it goes. Garments take the shape of the body instead,
 * see `garments/allGarments.ts`.
 */
const wornModels: Record<
    Exclude<WornModel['name'], GarmentName | WeaponName>,
    { anchor: Anchor; build: BuildWorn }
> = {
    headband: { anchor: 'head', build: headband },
    crown: { anchor: 'head', build: crown },
    pointedHat: { anchor: 'head', build: pointedHat },
    saddlebags: { anchor: 'back', build: saddlebags },
};

/** An actor that can be dressed: what it wears, and every material that lights up with it. */
export interface Dressed {
    body: THREE.Object3D;
    anchors?: Partial<Record<Anchor, THREE.Object3D>>;
    /** Puts on garments, and one's own clothes where those leave a place free. */
    wear?: (garments: readonly Garment[]) => void;
    /** Takes weapons in hand, which are drawn at the anchors of the hands. */
    hold?: (weapons: HeldWeapons) => void;
    materials: readonly THREE.MeshStandardNodeMaterial[];
    worn: BuiltWorn[];
    lit: readonly THREE.MeshStandardNodeMaterial[];
}

const isHung = (name: WornModel['name']): name is keyof typeof wornModels =>
    Object.hasOwn(wornModels, name);

const isWeapon = (name: WornModel['name']): name is WeaponName => Object.hasOwn(weaponModels, name);

/** Differs whenever someone has to be dressed anew. */
export const getWornKey = (worn: readonly WornView[]): string =>
    worn.map(({ name, color, trim, slot }) => `${name}:${color}:${trim}:${slot}`).join();

/** Puts on what is worn, after taking off what was. */
export function dressActor(
    model: Dressed,
    worn: readonly WornView[],
    createMaterial: CreateMaterial,
): void {
    for (const { object } of model.worn) {
        object.removeFromParent();
        object.traverse((child) => {
            if (child instanceof THREE.Mesh) (child.geometry as THREE.BufferGeometry).dispose();
        });
    }
    const held: HeldWeapons = {};
    model.worn = worn.flatMap((wornModel) => {
        const { name, slot } = wornModel;
        if (isWeapon(name)) {
            const weapon = weaponModels[name];
            const isOff = slot === 'offHand';
            const hand = model.anchors?.[isOff ? 'offHand' : 'mainHand'];
            if (!hand) return [];
            const shape = weapon.create(wornModel);
            shape.body.computeBoundingBox();
            const behind = Math.max(0, -(shape.body.boundingBox?.min.x ?? 0));
            const built = buildWeapon(createMaterial, shape);
            held[isOff ? 'off' : 'main'] = { ...weapon, behind, open: built.open };
            hand.add(built.object);
            return [built];
        }
        if (!isHung(name)) return [];
        const { anchor, build } = wornModels[name];
        const place = model.anchors?.[anchor];
        if (!place) return [];
        const built = build(wornModel, createMaterial);
        place.add(built.object);
        return [built];
    });
    model.hold?.(held);
    model.wear?.(getGarments(worn));
    shadeBody(model.body);
    model.lit = [...model.materials, ...model.worn.flatMap(({ materials }) => materials)];
}
