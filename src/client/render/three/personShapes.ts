import * as THREE from 'three/webgpu';
import type { ClothSpec } from './cloth.ts';
import type { Paint } from './loftShapes.ts';
import {
    createKnob,
    createLoft,
    createUpright,
    mergeShapes,
    paintShape,
    ramp,
} from './loftShapes.ts';

/**
 * Where a person's joints are, in metres for someone 1.9 m tall, before `PersonBuild.size`. They look
 * along x, with y up, and their right hand towards z.
 */
export const JOINTS = {
    /** Above the ground. Everything above the legs is measured from here. */
    hip: 0.93,
    /** Of the thigh, and of the shin down to the ankle. */
    leg: 0.43,
    /** From the hips up. */
    midBack: 0.24,
    shoulder: 0.5,
    head: 0.8,
    /** Of an upper or a lower arm. */
    arm: 0.29,
};

/** How someone is built, each 1 for the usual. */
export interface PersonBuild {
    size: number;
    shoulders: number;
    hips: number;
    /** How far the belly reaches forward. */
    belly: number;
}

/** The rigid parts of a person, each in the space of the group that moves it. */
export type PersonPart =
    /** From the hips. */
    | 'hips'
    | 'chest'
    /** From the middle of the head. */
    | 'head'
    /** Hangs from the back of the head, and swings. */
    | 'hair'
    /** Along y, centred, from the shoulder or the elbow at -y. */
    | 'upperArm'
    | 'lowerArm'
    /** From the hip or the knee, down. */
    | 'thigh'
    | 'shin'
    /** Of a deer, see `hoofGarments.ts` and `beastGarments.ts`. People have neither. */
    | 'hoof'
    | 'beastBack';

/** Where someone wears a garment. Hats and bags are worn on anchors instead, see `wornModels.ts`. */
export type GarmentSlot = 'legs' | 'feet' | 'torso' | 'waist' | 'hands' | 'hooves' | 'back';

/** As `Paint`, or nothing where whatever is underneath shows. */
export type Cover = (...at: Parameters<Paint>) => THREE.Color | undefined;

type ByPart<Value> = Partial<Record<PersonPart, Value>>;

/** Something worn that takes the shape of the body, as far as it covers it. */
export interface Garment {
    slot: GarmentSlot;
    /** The name of the slot on its wearer's body, such as `hindHooves`. */
    place?: string;
    /** What lies closely on the body, painted on it. */
    cover?: ByPart<Cover>;
    /** Where it shows skin, so that nothing is worn underneath. */
    bares?: readonly PersonPart[];
    /** What else belongs to each part, painted. */
    add?: ByPart<readonly THREE.BufferGeometry[]>;
    /** The same for what shines by itself. */
    shine?: ByPart<readonly THREE.BufferGeometry[]>;
    /** What hangs loose, from the hips. */
    cloth?: readonly ClothSpec[];
}

/** What makes someone who they are. The body underneath is the same for everyone. */
export interface PersonLook {
    build: PersonBuild;
    skin: THREE.Color;
    /** What is always there, on the head and hanging from it: hair, a beard, glasses. */
    hair: ByPart<readonly THREE.BufferGeometry[]>;
    /** What they wear underneath everything. */
    under: ByPart<Cover>;
    /** Their own clothes, wherever they wear nothing else. */
    clothes: readonly Garment[];
}

/** Reused by every painter, which hands it back before the next call. */
const paint = new THREE.Color();
const EYE = new THREE.Color(0x231a1c);

/** The same colour, darker where it looks down. */
export const paintPlain =
    (color: THREE.Color, dark = 0.3): Paint =>
    (_corner, normal) =>
        paint.copy(color).multiplyScalar(1 - dark * ramp(normal.y, 0, -0.9));

function createBody({
    shoulders,
    hips,
    belly,
}: PersonBuild): Record<
    'hips' | 'chest' | 'upperArm' | 'lowerArm' | 'thigh' | 'shin',
    THREE.BufferGeometry
> {
    const half = JOINTS.arm / 2;
    const front = (reach: number) => reach + (belly - 1) * 0.12;
    return {
        hips: createUpright(
            [
                [-0.1, 0, 0.1, 0.11, 0.13 * hips],
                [-0.02, -0.005, front(0.125), 0.14, 0.175 * hips],
                [0.08, 0, front(0.12), 0.125, 0.165 * hips],
                [0.17, 0, front(0.105), 0.1, 0.135 * hips],
                [0.24, 0, front(0.105), 0.1, 0.13 * hips],
            ],
            10,
            { start: 0.02, end: 0 },
        ),
        chest: createUpright(
            [
                [0.17, 0, front(0.105), 0.1, 0.13],
                [0.27, 0, front(0.115), 0.105, 0.14 * shoulders],
                [0.36, 0.01, 0.14, 0.115, 0.165 * shoulders],
                [0.43, 0.005, 0.135, 0.12, 0.18 * shoulders],
                [0.5, 0, 0.105, 0.11, 0.2 * shoulders],
                [0.535, 0, 0.09, 0.095, 0.17 * shoulders],
                [0.565, 0, 0.06, 0.07, 0.09],
                [0.59, 0, 0.05, 0.055, 0.055],
                [0.7, 0.005, 0.047, 0.05, 0.05],
            ],
            10,
            { start: 0, end: 0 },
        ),
        upperArm: mergeShapes([
            createKnob([0, -half, 0], 0.056),
            createUpright(
                [
                    [-half, 0, 0.056, 0.056, 0.056],
                    [-0.06, 0, 0.052, 0.05, 0.05],
                    [0.04, 0, 0.046, 0.042, 0.043],
                    [half, 0, 0.036, 0.036, 0.036],
                ],
                6,
                { start: 0.03, end: 0.02 },
            ),
        ]),
        lowerArm: mergeShapes([
            createKnob([0, -half, 0], 0.038),
            createUpright(
                [
                    [-half, 0, 0.037, 0.037, 0.037],
                    [-0.07, 0, 0.042, 0.042, 0.041],
                    [0.04, 0, 0.033, 0.033, 0.032],
                    [half - 0.02, 0, 0.025, 0.025, 0.023],
                    [half + 0.01, 0, 0.038, 0.036, 0.024],
                    [half + 0.07, 0, 0.034, 0.03, 0.018],
                ],
                6,
                { start: 0.02, end: 0.035 },
            ),
            // The thumb.
            createLoft(
                [
                    { at: [0.03, half - 0.005, 0], size: [0.012, 0.014] },
                    { at: [0.052, half + 0.035, 0.008], size: [0.01, 0.011] },
                ],
                { up: [0, 0, 1], sides: 4, start: 0, end: 0.014 },
            ),
        ]),
        thigh: createUpright(
            [
                [0.03, 0, 0.09, 0.1, 0.085 * hips],
                [-0.08, 0, 0.088, 0.092, 0.08 * hips],
                [-0.17, 0.003, 0.08, 0.078, 0.072],
                [-0.26, 0.005, 0.07, 0.065, 0.062],
                [-0.35, 0.005, 0.06, 0.055, 0.054],
                [-JOINTS.leg, 0.005, 0.054, 0.05, 0.05],
            ],
            7,
            { start: 0.01, end: 0.02 },
        ),
        shin: mergeShapes([
            createKnob([0.003, 0, 0], 0.052),
            createUpright(
                [
                    [0.0, 0, 0.05, 0.052, 0.05],
                    [-0.08, -0.004, 0.047, 0.062, 0.051],
                    [-0.16, -0.006, 0.044, 0.062, 0.05],
                    [-0.24, -0.002, 0.04, 0.05, 0.043],
                    [-0.32, 0, 0.036, 0.04, 0.036],
                    [-JOINTS.leg, 0, 0.036, 0.038, 0.034],
                ],
                7,
                { start: 0.02, end: 0.02 },
            ),
        ]),
    };
}

/** A face with a nose, eyes and ears, and no hair. */
function createHead(skin: THREE.Color): THREE.BufferGeometry {
    const face = mergeShapes([
        createUpright(
            [
                [-0.168, 0.05, 0.055, 0.03, 0.04],
                [-0.14, 0.04, 0.088, 0.06, 0.07],
                [-0.085, 0.005, 0.138, 0.11, 0.112],
                [-0.02, 0, 0.15, 0.13, 0.135],
                [0.05, 0, 0.158, 0.145, 0.145],
                [0.12, -0.01, 0.12, 0.14, 0.13],
                [0.17, -0.02, 0.06, 0.08, 0.07],
            ],
            10,
            { start: 0.01, end: 0.02 },
        ),
        createLoft(
            [
                { at: [0.12, -0.04, 0], size: [0.032, 0.022] },
                { at: [0.155, -0.05, 0], size: [0.02, 0.017] },
            ],
            { up: [0, 1, 0], sides: 3, end: 0.025 },
        ),
        ...[-1, 1].map((side) =>
            createLoft(
                [
                    { at: [0, -0.01, side * 0.125], size: [0.025, 0.035] },
                    { at: [-0.012, 0, side * 0.16], size: [0.03, 0.04] },
                ],
                { up: [1, 0, 0], sides: 5, start: 0, end: 0.004 },
            ),
        ),
    ]);
    const eyes = [-1, 1].map((side) =>
        createLoft(
            [
                { at: [0.12, 0.018, side * 0.058], size: [0.028, 0.022] },
                { at: [0.152, 0.018, side * 0.056], size: [0.02, 0.016] },
            ],
            { up: [0, 1, 0], sides: 5, start: 0, end: 0.002 },
        ),
    );
    return mergeShapes([
        paintShape(face, (corner, normal) => {
            const jaw = 0.35 * ramp(normal.y, -0.5, -0.9);
            const lips = ramp(Math.hypot((corner.y + 0.1) * 1.6, corner.z), 0.05, 0.02);
            return paint
                .copy(skin)
                .multiplyScalar(1 - jaw - 0.2 * lips * ramp(corner.x, 0.05, 0.1));
        }),
        ...eyes.map((eye) => paintShape(eye, () => paint.copy(EYE), 0)),
    ]);
}

/**
 * Makes room for a coat over a skirt. What is shorter than the coat isn't seen, so it isn't there
 * either, and what is longer lies close under it and shows below its hem.
 */
function tuckCloth(cloth: readonly ClothSpec[]): ClothSpec[] {
    const getHem = ({ rows }: ClothSpec) => Math.min(...rows.map(({ y }) => y));
    return cloth.flatMap((under, index) => {
        const over = cloth.slice(index + 1).find(({ from, to }) => to - from > Math.PI);
        if (!over) return [under];
        if (getHem(under) > getHem(over) - 0.06) return [];
        const rows = under.rows.map((row) => {
            const outer = over.rows.find(({ y }) => y <= row.y) ?? over.rows.at(-1);
            if (!outer) return row;
            // Below the hem it widens again.
            const free = Math.max(0, outer.y - row.y) * 0.6;
            const fit = (one: number, limit: number) => Math.min(one, limit - 0.02 + free);
            return {
                y: row.y,
                front: fit(row.front, outer.front),
                back: fit(row.back, outer.back),
                side: fit(row.side, outer.side),
            };
        });
        return [{ ...under, rows, legRoom: 0.075, stiffness: over.stiffness ?? 1 }];
    });
}

/** From the bottom layer to the top one. */
const LAYERS: readonly GarmentSlot[] = ['legs', 'feet', 'torso', 'waist', 'hands'];
const PARTS: readonly PersonPart[] = [
    'hips',
    'chest',
    'head',
    'hair',
    'upperArm',
    'lowerArm',
    'thigh',
    'shin',
];

/** Someone dressed: the shape of each part, what of it shines, and what hangs loose. */
export interface DressedShapes {
    parts: ByPart<THREE.BufferGeometry>;
    shine: ByPart<THREE.BufferGeometry>;
    cloth: readonly ClothSpec[];
}

/** Dresses someone in garments, and in their own clothes wherever those leave a slot free. */
export function dressPerson(look: PersonLook, garments: readonly Garment[]): DressedShapes {
    const { build, skin, hair, under, clothes } = look;
    const layers = LAYERS.flatMap(
        (slot) => [...garments, ...clothes].find((garment) => garment.slot === slot) ?? [],
    );
    const body: ByPart<THREE.BufferGeometry> = createBody(build);
    const parts: DressedShapes['parts'] = {};
    const shine: DressedShapes['shine'] = {};
    for (const part of PARTS) {
        const isBare = layers.some(({ bares }) => bares?.includes(part));
        const covers = [
            isBare ? undefined : under[part],
            ...layers.map(({ cover }) => cover?.[part]),
        ].reverse();
        const base = body[part];
        const shapes = [
            ...(part === 'head' ? [createHead(skin)] : []),
            ...(base
                ? [
                      paintShape(base, (corner, normal, middle) => {
                          for (const cover of covers) {
                              const color = cover?.(corner, normal, middle);
                              if (color) return color;
                          }
                          const below = 0.3 * ramp(normal.y, -0.1, -0.9);
                          const chin = part === 'chest' ? 0.35 * ramp(corner.y, 0.6, 0.68) : 0;
                          return paint.copy(skin).multiplyScalar(1 - below - chin);
                      }),
                  ]
                : []),
            ...(hair[part] ?? []),
            ...layers.flatMap(({ add }) => add?.[part] ?? []),
        ];
        if (shapes.length > 0) parts[part] = mergeShapes(shapes);
        const bright = layers.flatMap((layer) => layer.shine?.[part] ?? []);
        if (bright.length > 0) shine[part] = mergeShapes(bright);
    }
    return { parts, shine, cloth: tuckCloth(layers.flatMap(({ cloth }) => cloth ?? [])) };
}
