import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import { createLoft, createUpright, mirrorShape, mute, placeShape, ramp } from '../loftShapes.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { createLump, finishShape, finishStripes, joinParts } from './dockRig.ts';
import { BRASS, INK, LINEN, litFromAbove } from './linerShapes.ts';

// A steamer trunk 1.6 units tall with its lid open, facing +x and standing on y = 0. A walrus lives in it, whose flippers
// stick out below. Shut, with the flippers pulled in, it is luggage.

export type SteamerTrunkBone =
    | 'trunk'
    | 'lid'
    | 'walrus'
    | 'head'
    | 'rightEyelid'
    | 'leftEyelid'
    | 'rightBrow'
    | 'leftBrow'
    | FlipperBone
    | `${FlipperBone}Arm`;
type FlipperBone = 'frontRight' | 'frontLeft' | 'hindRight' | 'hindLeft';

export const STEAMER_TRUNK_HEIGHT = 1.65;

/** Half of how long and wide the trunk is, and how tall without its lid. */
const BOX = { depth: 0.47, width: 0.71, height: 0.6 };
const LID = 0.3;
/** Its eyes: where they are in its head, and how large. */
const EYE = { x: 0.23, y: 0.2, z: 0.17, size: 0.118 };

/** Where its flippers belong on the ground, and where they come out of the trunk, as seen from that. */
export const FLIPPERS: Record<FlipperBone, { x: number; z: number; from: THREE.Vector3 }> = {
    frontRight: { x: 0.6, z: 0.56, from: new THREE.Vector3(0.36, 0.05, 0.46) },
    frontLeft: { x: 0.6, z: -0.56, from: new THREE.Vector3(0.36, 0.05, -0.46) },
    hindRight: { x: -0.5, z: 0.68, from: new THREE.Vector3(-0.32, 0.05, 0.5) },
    hindLeft: { x: -0.5, z: -0.68, from: new THREE.Vector3(-0.32, 0.05, -0.5) },
};
export const FLIPPER_NAMES = Object.keys(FLIPPERS) as FlipperBone[];

export const STEAMER_TRUNK_BONES: Record<SteamerTrunkBone, BoneSpot<SteamerTrunkBone>> = {
    trunk: { at: [0, 0.22, 0] },
    lid: { at: [-BOX.depth, BOX.height, 0], parent: 'trunk' },
    walrus: { at: [-0.02, 0.34, 0], parent: 'trunk' },
    head: { at: [0.1, 0.42, 0], parent: 'walrus' },
    // From above its eyes, so that they shut by growing down.
    rightEyelid: { at: [EYE.x, EYE.y + EYE.size, EYE.z], parent: 'head' },
    leftEyelid: { at: [EYE.x, EYE.y + EYE.size, -EYE.z], parent: 'head' },
    rightBrow: { at: [EYE.x + 0.02, EYE.y + 0.12, EYE.z], parent: 'head' },
    leftBrow: { at: [EYE.x + 0.02, EYE.y + 0.12, -EYE.z], parent: 'head' },
    frontRight: { at: [0.6, 0, 0.56] },
    frontLeft: { at: [0.6, 0, -0.56] },
    hindRight: { at: [-0.5, 0, 0.68] },
    hindLeft: { at: [-0.5, 0, -0.68] },
    frontRightArm: { at: [0.36, 0.05, 0.46], parent: 'trunk' },
    frontLeftArm: { at: [0.36, 0.05, -0.46], parent: 'trunk' },
    hindRightArm: { at: [-0.32, 0.05, 0.5], parent: 'trunk' },
    hindLeftArm: { at: [-0.32, 0.05, -0.5], parent: 'trunk' },
};

const paint = new THREE.Color();
const LEATHER = mute(0x84503c, 1, 1);
const LEATHER_LIT = mute(0xb9805f, 1, 1);
const LINING = mute(0x6fa8a0, 0.9, 0.95);
const HOLLOW = new THREE.Color(0x1c1016);

/** The corners of a box, each cut off a little, for rings around y or z. */
const CUT = 0.09;
const CORNERS = [1, 3, 5, 7].flatMap((part) => [
    (part * Math.PI) / 4 - CUT,
    (part * Math.PI) / 4 + CUT,
]);
const box = (depth: number, width: number) =>
    [depth / Math.cos(Math.PI / 4 - CUT), width / Math.cos(Math.PI / 4 - CUT)] as const;

const cache = new Map<number, { body: THREE.BufferGeometry; small: THREE.BufferGeometry }>();

/** Its shapes, built once for each colour of its walrus. `small` is too small to cast a shadow. */
export function getSteamerTrunkShapes(color: number) {
    const shapes = cache.get(color) ?? createSteamerTrunkShapes(color);
    cache.set(color, shapes);
    return shapes;
}

function createSteamerTrunkShapes(color: number) {
    const hide = mute(color, 1, 1);
    const hideLit = mute(color, 1, 1.16);
    const muzzle = mute(0xf0c4b4, 1, 1);
    const dark = mute(color, 0.8, 0.45);
    const body: BonePart<SteamerTrunkBone>[] = [];
    const small: BonePart<SteamerTrunkBone>[] = [];
    const add = (
        list: BonePart<SteamerTrunkBone>[],
        bone: SteamerTrunkBone,
        shape: THREE.BufferGeometry,
        by: Paint,
        shine = 0,
    ) => list.push({ bone, shape: finishShape(shape, by, shine) });
    const leather = litFromAbove(LEATHER, LEATHER_LIT, 0.4);
    const brass = litFromAbove(BRASS, mute(0xffdc8c, 1, 1), 0.35);
    const skin = litFromAbove(hide, hideLit, 0.35);
    const ivory: Paint = (corner) =>
        paint.copy(LINEN).lerp(muzzle, 0.5 * ramp(corner.y, -0.05, -0.2));

    // The trunk: leather with brass along every edge.
    const { depth, width, height } = BOX;
    const ring = (y: number, more = 0) => ({
        at: [0, y, 0] as const,
        size: box(depth + more, width + more),
    });
    body.push({
        bone: 'trunk',
        shape: finishStripes(
            createLoft(
                [
                    ring(0, 0.012),
                    ring(0.085, 0.012),
                    ring(0.086),
                    ring(height - 0.086),
                    ring(height - 0.085, 0.012),
                    ring(height, 0.012),
                    ring(height + 0.004, -0.045),
                ],
                { up: [1, 0, 0], angles: CORNERS, start: 0, end: -0.14 },
            ),
            CORNERS.length,
            (gap, corner, normal, middle) => {
                if (gap >= 6 && normal.y > 0.1) return paint.copy(HOLLOW);
                const isEdge = Math.abs(normal.x) > 0.3 && Math.abs(normal.z) > 0.3;
                return (isEdge || gap !== 2 ? brass : leather)(corner, normal, middle);
            },
        ),
    });
    // Straps, down its front and over its lid.
    for (const z of [-0.325, 0.325])
        add(
            body,
            'trunk',
            createLoft(
                [
                    { at: [depth, 0.05, z], size: box(0.012, 0.05) },
                    { at: [depth, height - 0.05, z], size: box(0.012, 0.05) },
                ],
                { up: [1, 0, 0], angles: CORNERS, end: 0 },
            ),
            brass,
        );
    const lidRings = [-1, -0.86, -0.53, -0.38, 0.38, 0.53, 0.86, 1].map((part) => {
        const more = [0.86, 1].includes(Math.abs(part)) ? 0.014 : 0;
        return {
            at: [depth, 0, part * (width + 0.03)] as const,
            size: [LID + more, depth + 0.03 + more] as const,
        };
    });
    body.push({
        bone: 'lid',
        shape: finishStripes(
            createLoft(lidRings, {
                up: [0, 1, 0],
                angles: [-96, -62, -32, 0, 32, 62, 96].map((angle) => (angle / 180) * Math.PI),
                start: 0,
                end: 0,
            }),
            7,
            (gap, corner, normal, middle) => {
                if (normal.y < -0.9) return paint.copy(LINING);
                return (gap % 2 === 0 && gap < 7 ? brass : leather)(corner, normal, middle);
            },
        ),
    });
    // The clasp, and what is left of a journey: two labels, and a postcard in the lid.
    add(
        body,
        'lid',
        createLoft(
            [
                { at: [depth * 2 + 0.02, 0.09, 0], size: [0.03, 0.08] },
                { at: [depth * 2 + 0.025, -0.12, 0], size: [0.03, 0.055] },
            ],
            { up: [1, 0, 0], sides: 6, start: 0, end: 0.04 },
        ),
        brass,
    );
    const createLabel = (long: number, wide: number, sides: number) =>
        createLoft(
            [
                { at: [0, 0, 0], size: [long, wide] },
                { at: [0, 0.012, 0], size: [long, wide] },
            ],
            { up: [1, 0, 0], sides, end: 0 },
        );
    const lean = 0.42;
    add(
        small,
        'lid',
        placeShape(createLabel(0.13, 0.13, 8), [depth * 1.32, LID * 0.93, 0.02], [0, 0.3, -lean]),
        () => paint.copy(LINEN),
    );
    add(
        small,
        'lid',
        placeShape(createLabel(0.08, 0.08, 8), [depth * 1.33, LID * 0.945, 0.02], [0, 0.3, -lean]),
        () => paint.setHex(0xd9484a),
    );
    add(
        small,
        'lid',
        placeShape(createLabel(0.17, 0.2, 4), [depth * 1.2, -0.038, 0.36], [Math.PI, 0.35, 0]),
        () => paint.copy(LINEN),
    );

    // The walrus: a heap of it, up to its neck in the trunk.
    add(
        body,
        'walrus',
        createUpright(
            [
                [-0.1, 0, 0.32, 0.32, 0.5],
                [0.2, 0, 0.33, 0.32, 0.5],
                [0.38, 0.0, 0.28, 0.27, 0.4],
                [0.52, -0.02, 0.16, 0.18, 0.24],
            ],
            9,
            { end: 0.02 },
        ),
        skin,
        0.05,
    );
    add(
        body,
        'head',
        createLoft(
            [
                { at: [-0.22, 0.02, 0], size: [0.17, 0.2] },
                { at: [-0.05, 0.05, 0], size: [0.27, 0.32], below: 0.24 },
                { at: [0.13, 0.03, 0], size: [0.27, 0.33], below: 0.22 },
                { at: [0.28, -0.02, 0], size: [0.18, 0.26], below: 0.16 },
                { at: [0.36, -0.04, 0], size: [0.12, 0.17], below: 0.12 },
            ],
            { up: [0, 1, 0], sides: 9, start: 0.05, end: 0.03 },
        ),
        skin,
        0.05,
    );
    add(small, 'head', createLump([0.41, 0.075, 0], 0.062, 6), () => paint.copy(dark));
    const both = (
        list: BonePart<SteamerTrunkBone>[],
        [right, left]: readonly [SteamerTrunkBone, SteamerTrunkBone],
        create: () => THREE.BufferGeometry,
        by: Paint,
        shine = 0,
    ) => {
        add(list, right, create(), by, shine);
        list.push({ bone: left, shape: mirrorShape(finishShape(create(), by, shine)) });
    };
    const head = ['head', 'head'] as const;
    // Two soft pads, and a tusk out of each.
    both(
        body,
        head,
        () =>
            createLoft(
                [
                    { at: [0.24, -0.07, 0.13], size: [0.11, 0.12] },
                    { at: [0.36, -0.07, 0.125], size: [0.14, 0.145] },
                    { at: [0.45, -0.08, 0.11], size: [0.09, 0.1] },
                ],
                { up: [0, 1, 0], sides: 7, start: 0, end: 0.03 },
            ),
        litFromAbove(muzzle, mute(0xffe0d2, 1, 1), 0.3),
        0.05,
    );
    both(
        body,
        head,
        () =>
            createLoft(
                [
                    { at: [0.37, -0.12, 0.14], size: [0.062, 0.058] },
                    { at: [0.47, -0.34, 0.175], size: [0.056, 0.052] },
                    { at: [0.52, -0.56, 0.2], size: [0.036, 0.034] },
                ],
                { up: [1, 0, 0], sides: 6, end: 0.13 },
            ),
        ivory,
        0.12,
    );
    // Large eyes, which look up at everyone.
    const eye = [EYE.x, EYE.y, EYE.z] as const;
    both(
        body,
        head,
        () => createLump(eye, EYE.size, 7),
        () => paint.copy(LINEN),
        0.3,
    );
    both(
        small,
        head,
        () => createLump([EYE.x + 0.078, EYE.y + 0.03, EYE.z - 0.02], 0.062, 6),
        () => paint.copy(INK),
    );
    both(
        small,
        head,
        () => createLump([EYE.x + 0.128, EYE.y + 0.062, EYE.z + 0.005], 0.022, 4),
        () => paint.set(0xffffff),
        0.8,
    );
    // As large as the whole eye while they rest.
    const across = EYE.size * 1.22;
    both(
        body,
        ['rightEyelid', 'leftEyelid'],
        () =>
            createUpright(
                [
                    [-EYE.size * 2, 0, across * 0.6, across * 0.6, across * 0.6],
                    [-EYE.size * 1.3, 0, across * 1.2, across, across * 1.05],
                    [-EYE.size * 0.6, 0, across * 1.2, across, across * 1.05],
                    [0, 0, across * 0.6, across * 0.6, across * 0.6],
                ],
                7,
                { start: 0, end: 0.02 },
            ),
        skin,
    );
    // Its brows are high in the middle, as those of someone who has been left at a station.
    both(
        small,
        ['rightBrow', 'leftBrow'],
        () =>
            createLoft(
                [
                    { at: [0.05, 0.075, -0.1], size: [0.035, 0.03] },
                    { at: [0.05, 0.045, 0.0], size: [0.042, 0.03] },
                    { at: [0.0, -0.03, 0.11], size: [0.022, 0.02] },
                ],
                { up: [0, 1, 0], sides: 4, start: 0.01, end: 0.02 },
            ),
        () => paint.copy(dark),
    );

    // Its flippers: an arm out of the bottom of the trunk, and a flat hand on the floor.
    for (const [right, left, turn] of [
        ['frontRight', 'frontLeft', -0.45],
        ['hindRight', 'hindLeft', -2.1],
    ] as const) {
        both(
            body,
            [`${right}Arm`, `${left}Arm`],
            () =>
                createLoft(
                    [
                        { at: [-0.08, 0, 0], size: [0.11, 0.13] },
                        { at: [0.5, 0, 0], size: [0.095, 0.12] },
                        { at: [1.05, 0, 0], size: [0.06, 0.09] },
                    ],
                    { up: [0, 1, 0], sides: 6, end: 0.02 },
                ),
            skin,
        );
        both(
            body,
            [right, left],
            () =>
                placeShape(
                    createLoft(
                        [
                            { at: [-0.12, 0.06, 0], size: [0.06, 0.08], below: 0.05 },
                            { at: [0.06, 0.05, 0], size: [0.05, 0.16], below: 0.045 },
                            { at: [0.24, 0.025, 0], size: [0.025, 0.2], below: 0.022 },
                            { at: [0.33, 0.015, 0.03], size: [0.014, 0.13], below: 0.014 },
                        ],
                        { up: [0, 1, 0], sides: 6, start: 0.02, end: 0.05 },
                    ),
                    [0, 0, 0],
                    [0, turn, 0],
                ),
            skin,
        );
    }
    return {
        body: joinParts(body, STEAMER_TRUNK_BONES),
        small: joinParts(small, STEAMER_TRUNK_BONES),
    };
}
