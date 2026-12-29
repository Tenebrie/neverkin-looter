import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import { createLoft, createUpright, mute, placeShape, ramp } from '../loftShapes.ts';
import { down } from './figureShapes.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { finishShape, joinParts } from './dockRig.ts';
import {
    createAlmond,
    createCoralBranch,
    createEveningShoe,
    INK,
    LINEN,
    litFromAbove,
    paintSlate,
    SLATE,
    SLATE_LIT,
} from './linerShapes.ts';
import type { Place } from './monsterShapes.ts';

// Two dancers who are one creature, 2.2 units tall. They turn around what lies between them, so neither faces +x. As
// they rest, she is at -x and looks at him, and he is at +x and looks at her. Their joined hands point to +z.

export type CoupleBone =
    | 'turn'
    | 'pair'
    | 'hem'
    | 'lady'
    | 'ladyHead'
    | 'ladyCoral'
    | 'gentleman'
    | 'gentlemanHead'
    | 'gentlemanCoral'
    | 'hands'
    | 'rightTail'
    | 'middleTail'
    | 'leftTail'
    | 'rightThigh'
    | 'rightShin'
    | 'rightFoot'
    | 'leftThigh'
    | 'leftShin'
    | 'leftFoot';

export const COUPLE_HEIGHT = 2.2;
export const COUPLE_LEG = { upper: 0.47, lower: 0.47, ankle: 0.08 };
/** How high their waists are, and where the middle of her gown and he are, along x. */
export const COUPLE_WAIST = 1.02;
const LADY = -0.17;
const GENTLEMAN = 0.3;
const HEM = { low: -0.94, radius: 0.72 };
const LEG = 0.09;

/** Where his feet belong. */
export const COUPLE_FEET = { x: GENTLEMAN - 0.02, z: 0.11 };
/** The three tails of his coat, by how far around his back each is. */
export const COUPLE_TAILS = [
    ['rightTail', 0.75],
    ['middleTail', 0],
    ['leftTail', -0.75],
] as const;

const getTailSpot = (angle: number): BoneSpot<CoupleBone> => ({
    at: [GENTLEMAN + 0.09 * Math.cos(angle), 0.02, 0.13 * Math.sin(angle)],
    parent: 'pair',
    turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -angle, 0)),
});

export const COUPLE_BONES: Record<CoupleBone, BoneSpot<CoupleBone>> = {
    turn: { at: [0, 0, 0] },
    pair: { at: [0, COUPLE_WAIST, 0], parent: 'turn' },
    hem: { at: [LADY, HEM.low, 0], parent: 'pair' },
    lady: { at: [LADY, 0, 0], parent: 'pair' },
    ladyHead: { at: [-0.05, 0.54, 0], parent: 'lady' },
    ladyCoral: { at: [-0.05, 0.13, 0], parent: 'ladyHead' },
    gentleman: { at: [GENTLEMAN, 0, 0], parent: 'pair' },
    gentlemanHead: { at: [0, 0.66, 0], parent: 'gentleman' },
    gentlemanCoral: { at: [0.03, 0.15, 0], parent: 'gentlemanHead' },
    hands: { at: [0.06, 0.42, 0.16], parent: 'pair' },
    rightTail: getTailSpot(COUPLE_TAILS[0][1]),
    middleTail: getTailSpot(COUPLE_TAILS[1][1]),
    leftTail: getTailSpot(COUPLE_TAILS[2][1]),
    rightThigh: { at: [COUPLE_FEET.x, COUPLE_WAIST, LEG], parent: 'turn' },
    rightShin: { at: [0, -COUPLE_LEG.upper, 0], parent: 'rightThigh' },
    rightFoot: { at: [0, -COUPLE_LEG.lower, 0], parent: 'rightShin' },
    leftThigh: { at: [COUPLE_FEET.x, COUPLE_WAIST, -LEG], parent: 'turn' },
    leftShin: { at: [0, -COUPLE_LEG.upper, 0], parent: 'leftThigh' },
    leftFoot: { at: [0, -COUPLE_LEG.lower, 0], parent: 'leftShin' },
};

const paint = new THREE.Color();
const PLEATS = 8;

/** Lays folds into a skirt, deeper towards its hem, and makes room in it for whoever stands at +x. */
function foldSkirt(shape: THREE.BufferGeometry): THREE.BufferGeometry {
    const position = shape.getAttribute('position');
    for (let corner = 0; corner < position.count; corner++) {
        const [x, y, z] = [position.getX(corner), position.getY(corner), position.getZ(corner)];
        const deep = ramp(y, -0.1, HEM.low);
        const angle = Math.atan2(z, x);
        const fold = 1 + 0.11 * deep * Math.cos(angle * PLEATS);
        const room = 1 - 0.36 * deep * Math.max(0, Math.cos(angle)) ** 3;
        position.setX(corner, x * fold * room);
        position.setZ(corner, z * fold);
    }
    // Every face has corners of its own, so this leaves them flat.
    shape.computeVertexNormals();
    return shape;
}

const cache = new Map<number, { body: THREE.BufferGeometry; small: THREE.BufferGeometry }>();

/** Their shapes, built once for each colour of her gown. `small` is too small to cast a shadow. */
export function getCoupleShapes(color: number) {
    const shapes = cache.get(color) ?? createCoupleShapes(color);
    cache.set(color, shapes);
    return shapes;
}

function createCoupleShapes(color: number) {
    const red = mute(color, 1, 1);
    const litRed = mute(color, 1, 1.22);
    const hemRed = mute(0xff9a86, 1, 1);
    const rose = mute(0xf58f92, 1, 1);
    const roseLit = mute(0xffb9b0, 1, 1);
    const plum = mute(0xd4587e, 1, 1);
    const plumLit = mute(0xf088a0, 1, 1);
    const linen = litFromAbove(LINEN, LINEN, 0.3);
    const gown = litFromAbove(red, litRed, 0.55);
    const herSkin = litFromAbove(rose, roseLit, 0.3);
    const hisSkin = litFromAbove(plum, plumLit, 0.3);

    const body: BonePart<CoupleBone>[] = [];
    const small: BonePart<CoupleBone>[] = [];
    const add = (
        list: BonePart<CoupleBone>[],
        bone: CoupleBone,
        shape: THREE.BufferGeometry,
        by: Paint,
        shine = 0,
    ) => list.push({ bone, shape: finishShape(shape, by, shine) });

    // Her gown. Its folds catch the light, and its hem draws the circle that they dance.
    body.push({
        bone: 'lady',
        shape: finishShape(
            foldSkirt(
                createUpright(
                    [
                        [HEM.low, 0, HEM.radius, HEM.radius, HEM.radius],
                        [
                            HEM.low + 0.09,
                            0,
                            HEM.radius * 0.93,
                            HEM.radius * 0.93,
                            HEM.radius * 0.93,
                        ],
                        [-0.55, 0, 0.45, 0.45, 0.44],
                        [-0.24, 0, 0.23, 0.23, 0.23],
                        [0.02, 0, 0.115, 0.115, 0.13],
                    ],
                    PLEATS * 2,
                    { start: -0.1 },
                ),
            ),
            (corner, normal, middle) => {
                if (normal.y < -0.4) return paint.copy(red).multiplyScalar(0.3);
                if (middle.y < HEM.low + 0.08) return paint.copy(hemRed);
                return gown(corner, normal, middle);
            },
            0.06,
        ),
        bends: { with: 'hem', share: ({ y }) => ramp(y, -0.05, HEM.low) },
    });
    // Her bodice, and her bare shoulders above it. She leans away from him, as one does.
    add(
        body,
        'lady',
        createUpright(
            [
                [-0.02, 0, 0.115, 0.115, 0.13],
                [0.14, -0.01, 0.105, 0.1, 0.115],
                [0.29, -0.02, 0.135, 0.105, 0.15],
                [0.35, -0.025, 0.1, 0.09, 0.15],
            ],
            8,
        ),
        gown,
        0.06,
    );
    add(
        body,
        'lady',
        createUpright(
            [
                [0.33, -0.025, 0.09, 0.085, 0.14],
                [0.41, -0.035, 0.075, 0.075, 0.175],
                [0.46, -0.04, 0.045, 0.05, 0.08],
                [0.58, -0.045, 0.04, 0.04, 0.042],
            ],
            7,
            { end: 0 },
        ),
        herSkin,
        0.06,
    );
    // Faces like masks: high cheekbones, a ridge for a nose, and a small pointed chin.
    const createFace = (long: number) =>
        createUpright(
            [
                [-0.06 - long, 0.085, 0.022, 0.03, 0.022],
                [-0.03, 0.04, 0.085, 0.09, 0.08],
                [0.07, 0.01, 0.105, 0.115, 0.118],
                [0.16, -0.02, 0.085, 0.1, 0.095],
                [0.2, -0.03, 0.04, 0.05, 0.045],
            ],
            6,
            { start: 0.01, end: 0.01 },
        );
    // Large eyes, half shut under heavy lids.
    for (const [bone, long, skin, turn] of [
        ['ladyHead', 0.09, herSkin, (shape: THREE.BufferGeometry) => shape],
        ['gentlemanHead', 0.1, hisSkin, turnAround],
    ] as const) {
        add(body, bone, turn(createFace(long)), skin, 0.06);
        for (const side of [-1, 1]) {
            const place = (shape: THREE.BufferGeometry, out: number, high: number) =>
                turn(
                    placeShape(
                        shape,
                        [0.083 + out, 0.055 + high, side * (0.056 + out * 0.5)],
                        [0, -side * 0.5, side * -0.22],
                    ),
                );
            add(
                small,
                bone,
                place(createAlmond(0.105, 0.036, 0.008), 0.002, 0),
                () => paint.copy(LINEN),
                0.25,
            );
            add(small, bone, place(createAlmond(0.045, 0.034, 0.01), 0.007, -0.004), () =>
                paint.copy(INK),
            );
            add(small, bone, place(createAlmond(0.135, 0.02, 0.014), 0.004, 0.036), () =>
                paint.copy(INK),
            );
        }
    }

    // Her hair of coral is swept back, and his stands up like a crown.
    const coral =
        (deep: THREE.Color, pale: THREE.Color, near: number, far: number): Paint =>
        (corner) =>
            paint.copy(deep).lerp(pale, ramp(corner.length(), near, far));
    const herCoral = coral(mute(0xe0506a, 1, 1), mute(0xffb3a2, 1, 1), 0.12, 0.42);
    const hisCoral = coral(mute(0xb23464, 1, 1), mute(0xff9cb4, 1, 1), 0.1, 0.36);
    for (let index = 0; index < 7; index++) {
        const side = (index - 3) / 3;
        const long = 0.42 - 0.09 * Math.abs(side) + (index % 2) * 0.03;
        const [out, back] = [Math.sin(side * 1.35), Math.cos(side * 1.35)];
        for (const shape of createCoralBranch(
            [-0.02 - 0.03 * back, -0.02, out * 0.05],
            [-back * long * 0.5, 0.13, out * long * 0.5],
            [-back * long * 0.95, 0.24 + 0.06 * (index % 2), out * long],
            0.042,
            [-back * long * 0.55, 0.32 - 0.03 * (index % 2), out * long * 0.72],
        ))
            add(body, 'ladyCoral', shape, herCoral, 0.1);
    }
    for (let index = 0; index < 7; index++) {
        const angle = (index / 7) * Math.PI * 2 + 0.2;
        const [ahead, out] = [Math.cos(angle), Math.sin(angle)];
        const long = 0.3 + 0.05 * (index % 2);
        for (const shape of createCoralBranch(
            [ahead * 0.05, -0.03, out * 0.05],
            [ahead * 0.17, 0.09, out * 0.18],
            [ahead * 0.25, long, out * 0.27],
            0.044,
            index % 2 === 0 ? [ahead * 0.34, 0.15, out * 0.34] : undefined,
        ))
            add(body, 'gentlemanCoral', shape, hisCoral, 0.1);
    }

    // His coat, his shirt, and his collar.
    add(
        body,
        'gentleman',
        createUpright(
            [
                [-0.1, 0, 0.12, 0.11, 0.15],
                [0.06, 0, 0.115, 0.11, 0.14],
                [0.28, 0, 0.14, 0.145, 0.2],
                [0.45, 0, 0.145, 0.13, 0.27],
                [0.53, 0, 0.1, 0.085, 0.17],
            ],
            10,
            { end: 0.02 },
        ),
        paintSlate,
    );
    add(
        body,
        'gentleman',
        createLoft(
            [
                { at: [-0.108, 0.02, 0], size: [0.03, 0.05] },
                { at: [-0.142, 0.27, 0], size: [0.03, 0.095] },
                { at: [-0.125, 0.45, 0], size: [0.03, 0.105] },
                { at: [-0.075, 0.54, 0], size: [0.03, 0.06] },
            ],
            { up: [-1, 0, 0], sides: 4, start: 0.04, end: 0 },
        ),
        linen,
    );
    add(
        body,
        'gentleman',
        createUpright(
            [
                [0.52, 0, 0.09, 0.1, 0.1],
                [0.64, 0, 0.09, 0.1, 0.11],
            ],
            7,
            { end: -0.02 },
        ),
        linen,
    );
    add(
        body,
        'gentlemanHead',
        createUpright(
            [
                [-0.1, 0, 0.05, 0.05, 0.05],
                [0.06, 0, 0.05, 0.05, 0.05],
            ],
            6,
        ),
        hisSkin,
    );

    // The tails of his coat, wide enough to be his half of the circle when they fly.
    for (const [bone, angle] of COUPLE_TAILS) {
        const wide = angle === 0 ? 0.13 : 0.15;
        add(
            body,
            bone,
            createLoft(
                [
                    { at: [0, 0.04, 0], size: [0.025, wide * 0.75] },
                    { at: [0.05, -0.3, 0], size: [0.022, wide * 1.15] },
                    { at: [0.07, -0.6, 0], size: [0.018, wide * 1.2] },
                ],
                { up: [1, 0, 0], sides: 4, end: 0.18 },
            ),
            (corner, normal) =>
                paint
                    .copy(SLATE)
                    .lerp(
                        SLATE_LIT,
                        Math.max(0.6 * ramp(normal.x, 0.2, 0.95), ramp(corner.y, -0.45, -0.75)),
                    ),
        );
    }

    // Their arms. Each is one piece with whom it belongs to, but for the two that hold each other's hand.
    const limb = (points: readonly Place[], thick: number) =>
        createLoft(
            points.map((at, index) => ({
                at,
                size: [thick * (1 - 0.12 * index), thick * (1 - 0.12 * index)],
            })),
            { up: [0.1, 1, 0.12], sides: 5, end: thick * 0.5 },
        );
    const [handsX, handsY, handsZ] = COUPLE_BONES.hands.at;
    const toHands = (shape: THREE.BufferGeometry) => placeShape(shape, [-handsX, -handsY, -handsZ]);
    add(
        body,
        'hands',
        toHands(
            limb(
                [
                    [LADY - 0.03, 0.4, 0.17],
                    [LADY + 0.06, 0.34, 0.42],
                    [0.05, 0.47, 0.66],
                ],
                0.05,
            ),
        ),
        herSkin,
        0.06,
    );
    add(
        body,
        'hands',
        toHands(
            limb(
                [
                    [GENTLEMAN, 0.46, 0.24],
                    [GENTLEMAN - 0.02, 0.36, 0.48],
                    [0.14, 0.44, 0.63],
                ],
                0.07,
            ),
        ),
        paintSlate,
    );
    add(
        body,
        'hands',
        toHands(
            limb(
                [
                    [0.17, 0.43, 0.61],
                    [0.05, 0.49, 0.7],
                ],
                0.056,
            ),
        ),
        hisSkin,
    );
    // His other hand is on her back, and hers on his arm.
    add(
        body,
        'gentleman',
        placeShape(
            limb(
                [
                    [GENTLEMAN, 0.45, -0.24],
                    [0.14, 0.3, -0.4],
                    [-0.1, 0.27, -0.25],
                ],
                0.07,
            ),
            [-GENTLEMAN, 0, 0],
        ),
        paintSlate,
    );
    add(
        body,
        'gentleman',
        placeShape(
            limb(
                [
                    [-0.08, 0.27, -0.26],
                    [-0.22, 0.27, -0.16],
                ],
                0.055,
            ),
            [-GENTLEMAN, 0, 0],
        ),
        hisSkin,
    );
    add(
        body,
        'lady',
        placeShape(
            limb(
                [
                    [LADY - 0.03, 0.4, -0.16],
                    [0, 0.39, -0.38],
                    [GENTLEMAN - 0.06, 0.47, -0.29],
                ],
                0.05,
            ),
            [-LADY, 0, 0],
        ),
        herSkin,
        0.06,
    );

    const { ankle } = COUPLE_LEG;
    for (const side of ['right', 'left'] as const) {
        const leg = (rings: Parameters<typeof down>[0]) =>
            createLoft(down(rings), { up: [1, 0, 0], sides: 6 });
        add(
            body,
            `${side}Thigh`,
            leg([
                [0.02, 0.085, 0.08],
                [-COUPLE_LEG.upper, 0.06, 0.056],
            ]),
            paintSlate,
        );
        add(
            body,
            `${side}Shin`,
            leg([
                [0.02, 0.062, 0.058],
                [-COUPLE_LEG.lower + 0.02, 0.048, 0.046],
            ]),
            paintSlate,
        );
        add(body, `${side}Foot`, turnAround(createEveningShoe(ankle, 0.27)), (_corner, normal) =>
            paint.copy(INK).lerp(SLATE_LIT, 0.8 * ramp(normal.y, 0.5, 0.95)),
        );
    }
    return { body: joinParts(body, COUPLE_BONES), small: joinParts(small, COUPLE_BONES) };
}

/** Turns around what was made to look at +x. */
const turnAround = (shape: THREE.BufferGeometry) => placeShape(shape, [0, 0, 0], [0, Math.PI, 0]);
