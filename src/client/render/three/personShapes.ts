import * as THREE from 'three/webgpu';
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
    /** Hang from the hips. The sides go along with the legs, and the back trails behind. */
    | 'skirtLeft'
    | 'skirtRight'
    | 'skirtBack';

export type PersonShapes = Readonly<Record<PersonPart, THREE.BufferGeometry | undefined>>;

/** What makes someone who they are. The body underneath is the same for everyone. */
export interface PersonLook {
    build: PersonBuild;
    skin: THREE.Color;
    /** What covers the body closely, painted on it. Skin where nothing is given. */
    paint: Partial<Record<PersonPart, Paint>>;
    /** What else belongs to each part, painted: clothes, hair, boots. */
    add: Partial<Record<PersonPart, readonly THREE.BufferGeometry[]>>;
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
                [-0.165, 0.06, 0.035, 0.03, 0.035],
                [-0.14, 0.05, 0.06, 0.05, 0.06],
                [-0.09, 0.01, 0.12, 0.1, 0.1],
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
            const jaw = 0.4 * ramp(normal.y, -0.2, -0.8);
            const lips = ramp(Math.hypot((corner.y + 0.1) * 1.6, corner.z), 0.05, 0.02);
            return paint
                .copy(skin)
                .multiplyScalar(1 - jaw - 0.12 * lips * ramp(corner.x, 0.05, 0.1));
        }),
        ...eyes.map((eye) => paintShape(eye, () => paint.copy(EYE), 0)),
    ]);
}

/** Someone's shapes, built once for each look. Each body gets copies, and may let go of them. */
const built = new Map<PersonLook, PersonShapes>();
export function getPersonShapes(look: PersonLook): PersonShapes {
    const known = built.get(look);
    if (known) return known;
    const { build, skin, add } = look;
    const body = createBody(build);
    const bare: Paint = (corner, normal) =>
        paint
            .copy(skin)
            .multiplyScalar(
                1 - 0.3 * ramp(normal.y, -0.1, -0.9) - 0.35 * ramp(corner.y, 0.6, 0.68),
            );
    const dress = (part: keyof typeof body) =>
        mergeShapes([paintShape(body[part], look.paint[part] ?? bare), ...(add[part] ?? [])]);
    const only = (part: PersonPart) => (add[part]?.length ? mergeShapes(add[part]) : undefined);
    const shapes: PersonShapes = {
        hips: dress('hips'),
        chest: dress('chest'),
        upperArm: dress('upperArm'),
        lowerArm: dress('lowerArm'),
        thigh: dress('thigh'),
        shin: dress('shin'),
        head: mergeShapes([createHead(skin), ...(add.head ?? [])]),
        hair: only('hair'),
        skirtLeft: only('skirtLeft'),
        skirtRight: only('skirtRight'),
        skirtBack: only('skirtBack'),
    };
    built.set(look, shapes);
    return shapes;
}
