import type { Worn } from './coveredParts.ts';
import { fillLimb, findHem, showFeathers } from './coveredParts.ts';
import * as THREE from 'three/webgpu';
import type { ClothSpec } from './cloth.ts';
import type { PersonBuild } from './personBuild.ts';
import { getTorso } from './personBuild.ts';
import type { FootPose, FootShape } from './walkingFeet.ts';
import { fitGarment } from './fitGarment.ts';
import type { Surface } from './facetedSkin.ts';
import { createSurfaceOf } from './facetedSkin.ts';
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

/** The rigid parts of a person, each in the space of the group that moves it. */
export type PersonPart =
    /** From the hips. */
    | 'hips'
    | 'chest'
    /** From the middle of the head. */
    | 'head'
    /** From the middle of the head: what a hat that sits close has no room for, such as a knot of hair or one's own hat. */
    | 'crest'
    /** Hangs from the back of the head, and swings. */
    | 'hair'
    /** What hangs there instead under a hat that hides the crest, where `hair` starts higher up than such a hat has room. */
    | 'tuckedHair'
    /** Along y, centred, from the shoulder or the elbow at -y. */
    | 'upperArm'
    | 'lowerArm'
    /** The same for what only one arm wears. Not mirrored: along z, out is ahead of 0 on the left arm, and behind it on the right one. */
    | 'leftUpperArm'
    | 'rightUpperArm'
    | 'leftLowerArm'
    | 'rightLowerArm'
    /** From the hip or the knee, down. Made for the right leg, and mirrored for the left one. */
    | 'thigh'
    | 'shin'
    /** What turns around the ankle, measured from the knee as well. */
    | 'foot'
    /** Of a deer, see `hoofGarments.ts` and `beastGarments.ts`. People have neither. */
    | 'hoof'
    | 'beastBack';

/** Where someone wears a garment. Hats and bags are worn on anchors instead, see `wornModels.ts`. */
export type GarmentSlot = 'legs' | 'feet' | 'torso' | 'waist' | 'hands' | 'hooves' | 'back';

/** As `Paint`, or nothing where whatever is underneath shows. */
export type Cover = (...at: Parameters<Paint>) => THREE.Color | undefined;

type ByPart<Value> = Partial<Record<PersonPart, Value>>;

/**
 * A cape, a hood or a collar, and what belongs to it. It is part of the chest, and left off by everyone with an `Anatomy`,
 * as their wings and their necks need the room. `capes.test.ts` finds what should be here and isn't.
 */
export interface Cape {
    add: readonly THREE.BufferGeometry[];
    shine?: readonly THREE.BufferGeometry[];
    /** What shows only where it is left off. */
    instead?: readonly THREE.BufferGeometry[];
}

/** Something worn that takes the shape of the body, as far as it covers it. */
export interface Garment {
    slot: GarmentSlot;
    /** Sewn for the usual build, and fitted to whoever wears it. Others are made for their wearer. */
    isUsual?: boolean;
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
    /** What stands off the back above the waist, or around the neck. See `Cape`. */
    cape?: Cape;
}

/** Where on someone more can grow, such as wings, and what it moves along with. */
export interface GrowingPlaces {
    /** From the hips up, turning with the chest. */
    chest: THREE.Object3D;
    /** Turns to where they walk. */
    pelvis: THREE.Object3D;
    /** The middle of the head, turning with it. */
    head: THREE.Object3D;
    /** The same, but hidden under hats that have no room for it. */
    crest: THREE.Object3D;
}

/** How someone moves right now, for what grows on them. */
export interface Growth {
    clock: number;
    step: number;
    /** From 0, standing, to 1, running. */
    pace: number;
    /** How fast they get ahead and to their right, in metres per second. */
    ahead: number;
    aside: number;
    /** How high a move has them off the ground, in metres. */
    rise: number;
    /** From 1, just hit, to 0, and whether they are in the middle of a move. */
    flash: number;
    isActing: boolean;
    /** Where the elbows are, the left one first, in the space of the chest. */
    elbows: readonly [THREE.Vector3, THREE.Vector3];
    /** Points all over their clothes and their legs, from the pelvis, for a tail or wings to stay outside of. */
    clothes: readonly THREE.Vector3[];
    /** All that is on the chest and on arms that hang down, in the space of the chest. Others once they dress. */
    torso: readonly THREE.BufferGeometry[];
}

/** What someone does whose head is about to be held, see `Anatomy.createGaze`. */
export interface HeldHead {
    step: number;
    /** Which way the chest is turned in the world, as `rotation.y`. */
    facing: number;
    /** From 0, standing, to 1, running, and how far they are in a stride of two steps, from 0 to 1. */
    pace: number;
    stride: number;
    /** Over the ground, along x and z, in metres per second. */
    velocity: THREE.Vector2;
    /** Where their body is. */
    from: THREE.Vector3;
    isActing: boolean;
    /** See `PersonBuild.size`. */
    size: number;
}

/** How a hat sits on a head: where its brim is, how far it is tipped back, in radians, and its size. */
export interface HatSeat {
    at: readonly [number, number, number];
    turn: number;
    size: number;
    /** See `HeadParts`. */
    isDeep: boolean;
}

/** How someone stands who isn't upright. All lengths are in metres, before `PersonBuild.size`. */
export interface Posture {
    /**
     * How far their hips are below those of a human who stands straight. Their legs bend backwards, as those of birds
     * seem to: what looks like a knee is a heel.
     */
    crouch: number;
    /** How much further apart each leg is from the middle than a human's of the same build. */
    apart: number;
    /** What their feet are like, by which they are kept on the ground. */
    foot: FootShape;
    /** How far the hips are behind the feet. */
    back: number;
    /** How far the body leans ahead from the hips, in radians. Their head stays level, and their hands go where they would. */
    lean: number;
    /** How far their hands swing in a run, where 1 is as far as a human's. Behind them there may be wings. */
    swing: number;
    /** How far above the hips a hand rests behind the back, where wings and a tail leave room for it. */
    handBehind: number;
    atEase: AtEase;
}

/**
 * How someone stands who has nothing to do: on one leg, with the other one bent and on its toes. Whatever they do next,
 * they do from the posture that this adds to.
 */
export interface AtEase {
    /** The leg that carries them: -1 for the left one, and 1 for the right one. */
    carries: -1 | 1;
    /** How far the hips are over towards that leg, and how much lower they are than otherwise. */
    over: number;
    lower: number;
    /** How much higher the hip of that leg is than the other one, and the shoulder over it lower, both in radians. */
    hips: number;
    shoulders: number;
    /** How much less the body leans ahead, in radians, which has the chest out. */
    proud: number;
    /** Where the foot of the other leg is, ahead of the middle and out from it, and how far its heel is up. */
    free: { ahead: number; out: number; heel: number };
}

/** What sets another kind of person apart from a human, with whom they share hands, moves and clothes. */
export interface Anatomy {
    /** Their head, painted, without what `PersonLook.hair` adds. */
    createHead: () => THREE.BufferGeometry;
    /** Limbs of another shape, each in the space of its part. */
    limbs: ByPart<THREE.BufferGeometry>;
    /** Fur or feathers, painted, which grow only where clothes don't cover them, see `coveredParts.ts`. */
    down: ByPart<readonly THREE.BufferGeometry[]>;
    /** Limbs where those can be seen, with the same corners as in `limbs`. */
    full: ByPart<THREE.BufferGeometry>;
    posture: Posture;
    /** Where the middle of their head is above the hips, in the space of the chest, before `PersonBuild.size`. */
    head: { ahead: number; up: number };
    /** Where hats sit on it, from its middle. */
    hat: HatSeat;
    /** Returns what changes how a head is held that was just put where that of a human would be. */
    createGaze: () => (head: THREE.Object3D, held: HeldHead) => void;
    /** Adds feet to an ankle, and returns what moves their toes and says how far the whole foot hangs, in radians. */
    growFoot: (
        ankle: THREE.Object3D,
        material: THREE.Material,
    ) => (pose: Readonly<FootPose>) => number;
    /** Adds what else grows on them, and returns what moves it. */
    grow: (places: GrowingPlaces, material: THREE.Material) => (now: Growth) => void;
}

/** What makes someone who they are. The body underneath is a human's, unless they have an `anatomy`. */
export interface PersonLook {
    build: PersonBuild;
    anatomy?: Anatomy;
    skin: THREE.Color;
    /** Their own eyes and brows, painted, on `getPersonFace`. Others have plain dark ones, unless they have an `anatomy`. */
    eyes?: readonly THREE.BufferGeometry[];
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

function createBody(
    build: PersonBuild,
): Record<'hips' | 'chest' | 'upperArm' | 'lowerArm' | 'thigh' | 'shin', THREE.BufferGeometry> {
    const half = JOINTS.arm / 2;
    const { hips } = build;
    const torso = getTorso(build);
    return {
        hips: createUpright(torso.hips, 10, { start: 0.02, end: 0 }),
        chest: createUpright(torso.chest, 10, { start: 0, end: 0 }),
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

/** The skull of a person, without a nose and ears. */
const createSkull = () =>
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
    );

let personFace: Surface | undefined;
/** What eyes and brows of a person lie on. */
export const getPersonFace = (): Surface => (personFace ??= createSurfaceOf(createSkull()));

/** The eyes of everyone who has none of their own. */
const createPlainEyes = () =>
    [-1, 1].map((side) =>
        paintShape(
            createLoft(
                [
                    { at: [0.12, 0.018, side * 0.058], size: [0.028, 0.022] },
                    { at: [0.152, 0.018, side * 0.056], size: [0.02, 0.016] },
                ],
                { up: [0, 1, 0], sides: 5, start: 0, end: 0.002 },
            ),
            () => paint.copy(EYE),
            0,
        ),
    );

/** A face with a nose and ears, and no hair. */
function createHead({ skin, eyes = createPlainEyes() }: PersonLook): THREE.BufferGeometry {
    const face = mergeShapes([
        createSkull(),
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
    return mergeShapes([
        paintShape(face, (corner, normal) => {
            const jaw = 0.35 * ramp(normal.y, -0.5, -0.9);
            const lips = ramp(Math.hypot((corner.y + 0.1) * 1.6, corner.z), 0.05, 0.02);
            return paint
                .copy(skin)
                .multiplyScalar(1 - jaw - 0.2 * lips * ramp(corner.x, 0.05, 0.1));
        }),
        ...eyes,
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

/** Just above the lower edge of a belt. */
const UNDER_BELT = 0.136;

/** Starts under a belt what would otherwise bulge out through it. */
const cinchCloth = (cloth: readonly ClothSpec[]): ClothSpec[] =>
    cloth.map((spec) => ({
        ...spec,
        rows: spec.rows.map((row, index) =>
            index === 0 ? { ...row, y: Math.min(row.y, UNDER_BELT) } : row,
        ),
    }));

/** The same garment with its cape as part of it, or with what is there without one. */
export function settleCape(garment: Garment, isWorn: boolean): Garment {
    const { cape, add, shine } = garment;
    if (!cape) return garment;
    const [shapes = [], bright = []] = isWorn ? [cape.add, cape.shine] : [cape.instead];
    return {
        ...garment,
        add: { ...add, chest: [...(add?.chest ?? []), ...shapes] },
        shine: { ...shine, chest: [...(shine?.chest ?? []), ...bright] },
    };
}

/** From the bottom layer to the top one. */
const LAYERS: readonly GarmentSlot[] = ['legs', 'feet', 'torso', 'waist', 'hands'];
const PARTS: readonly PersonPart[] = [
    'hips',
    'chest',
    'head',
    'crest',
    'hair',
    'tuckedHair',
    'upperArm',
    'lowerArm',
    'leftUpperArm',
    'rightUpperArm',
    'leftLowerArm',
    'rightLowerArm',
    'thigh',
    'shin',
    'foot',
];

/** Someone dressed: the shape of each part, what of it shines, and what hangs loose. */
export interface DressedShapes {
    parts: ByPart<THREE.BufferGeometry>;
    shine: ByPart<THREE.BufferGeometry>;
    cloth: readonly ClothSpec[];
}

/** Dresses someone in garments, and in their own clothes wherever those leave a slot free. */
export function dressPerson(
    look: PersonLook,
    garments: readonly Garment[],
    draped: readonly THREE.Vector3[] = [],
): DressedShapes {
    const { build, skin, hair, under, clothes, anatomy } = look;
    const layers = LAYERS.flatMap((slot) => {
        const garment = [...garments, ...clothes].find((one) => one.slot === slot);
        if (!garment) return [];
        const fitted = garment.isUsual ? fitGarment(garment, build) : garment;
        return [settleCape(fitted, !anatomy)];
    });
    const cloth = tuckCloth(layers.flatMap((layer) => layer.cloth ?? []));
    const hem = findHem(cloth, draped);
    const body: ByPart<THREE.BufferGeometry> = { ...createBody(build), ...anatomy?.limbs };
    const parts: DressedShapes['parts'] = {};
    const shine: DressedShapes['shine'] = {};
    for (const part of PARTS) {
        // What they wear under everything is their own plumage, if they have one.
        const isBare = !anatomy && layers.some(({ bares }) => bares?.includes(part));
        const covers = [
            isBare ? undefined : under[part],
            ...layers.map(({ cover }) => cover?.[part]),
        ].reverse();
        const worn: Worn = {
            covers: layers.flatMap(({ cover }) => cover?.[part] ?? []),
            shapes: layers.flatMap(({ add }) => add?.[part] ?? []),
            hem: part === 'thigh' ? hem : Infinity,
        };
        const [limb, full] = [body[part], anatomy?.full[part]];
        const base = limb && full ? fillLimb(limb, full, worn) : limb;
        const shapes = [
            ...(part === 'head' ? [anatomy?.createHead() ?? createHead(look)] : []),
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
            ...showFeathers(anatomy?.down[part] ?? [], worn),
            ...worn.shapes,
        ];
        if (shapes.length > 0) parts[part] = mergeShapes(shapes);
        const bright = layers.flatMap((layer) => layer.shine?.[part] ?? []);
        if (bright.length > 0) shine[part] = mergeShapes(bright);
    }
    const hasBelt = layers.some(({ slot }) => slot === 'waist');
    return { parts, shine, cloth: hasBelt ? cinchCloth(cloth) : cloth };
}
