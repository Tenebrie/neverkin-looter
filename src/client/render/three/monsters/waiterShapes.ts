import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import { createLoft, createUpright, mirrorShape, mute, ramp } from '../loftShapes.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { createLump, finishShape, joinParts } from './dockRig.ts';
import {
    along,
    BRASS,
    createCup,
    createEveningShoe,
    INK,
    LINEN,
    litFromAbove,
    paintSlate,
    SILVER,
    SILVER_LIT,
    SLATE,
    SLATE_LIT,
} from './linerShapes.ts';

// A waiter 2.4 units tall, facing +x and standing on y = 0, his right at +z. He is one crab, upright: his broad shell is his
// head and his body, dressed for the evening from the middle down. A tray stands on his right claw, and a cloth hangs over
// his left arm. Six thin legs carry him, in polished shoes.

export type WaiterBone =
    | 'shell'
    | 'moustache'
    | 'rightEye'
    | 'leftEye'
    | 'rightArm'
    | 'rightForearm'
    | 'rightClaw'
    | 'rightPincer'
    | 'leftArm'
    | 'leftForearm'
    | 'leftClaw'
    | 'leftPincer'
    | 'cloth'
    | 'tray'
    | 'firstCup'
    | 'secondCup'
    | 'thirdCup'
    | 'rightTail'
    | 'leftTail'
    | `${WaiterLeg}${'Thigh' | 'Shin' | 'Foot'}`;

export type WaiterLeg = `${'right' | 'left'}${'Front' | 'Middle' | 'Back'}`;

export const WAITER_HEIGHT = 2.45;
export const WAITER_ARM = { upper: 0.34, lower: 0.32 };
export const WAITER_LEG = { upper: 0.46, lower: 0.62, ankle: 0.08 };
/** How far his wrist is below the tray that his claw holds up. */
export const WAITER_GRIP = 0.56;

/**
 * Where each leg begins and where its shoe belongs, as seen from the figure, how far that points outwards, and when it is
 * its turn: three at a time, as crabs walk.
 */
export const WAITER_LEGS: readonly {
    name: WaiterLeg;
    side: 1 | -1;
    hip: readonly [x: number, z: number];
    spot: readonly [x: number, z: number];
    outwards: number;
    offset: number;
}[] = ([1, -1] as const).flatMap((side) => {
    const name = side > 0 ? 'right' : 'left';
    const [early, late] = side > 0 ? [0, 0.5] : [0.5, 0];
    return [
        {
            ...{ name: `${name}Front`, side, hip: [0.2, side * 0.24], spot: [0.34, side * 0.46] },
            ...{ outwards: 0.35, offset: early },
        },
        {
            ...{ name: `${name}Middle`, side, hip: [0.02, side * 0.3], spot: [0.03, side * 0.6] },
            ...{ outwards: 0.75, offset: late },
        },
        {
            ...{ name: `${name}Back`, side, hip: [-0.16, side * 0.24], spot: [-0.3, side * 0.48] },
            ...{ outwards: 1.15, offset: early },
        },
    ] as const;
});
/** How high his legs begin. */
export const WAITER_HIP = 0.84;

const legBones = {} as Record<`${WaiterLeg}${'Thigh' | 'Shin' | 'Foot'}`, BoneSpot<WaiterBone>>;
for (const { name, hip, spot } of WAITER_LEGS) {
    // All parts of a leg are aimed from the figure.
    legBones[`${name}Thigh`] = { at: [hip[0], WAITER_HIP, hip[1]] };
    legBones[`${name}Shin`] = { at: [spot[0], WAITER_HIP, spot[1]] };
    legBones[`${name}Foot`] = { at: [spot[0], WAITER_LEG.ankle, spot[1]] };
}

export const WAITER_BONES: Record<WaiterBone, BoneSpot<WaiterBone>> = {
    shell: { at: [0, 1.02, 0] },
    moustache: { at: [0.335, 0.53, 0], parent: 'shell' },
    rightEye: { at: [0.1, 0.74, 0.15], parent: 'shell' },
    leftEye: { at: [0.1, 0.74, -0.15], parent: 'shell' },
    // Both parts of an arm are aimed from the shell.
    rightArm: { at: [0.08, 0.4, 0.5], parent: 'shell' },
    rightForearm: { at: [0.12, 0.3, 0.8], parent: 'shell' },
    rightClaw: { at: [WAITER_ARM.lower, 0, 0], parent: 'rightForearm' },
    rightPincer: { at: [0.29, 0, -0.1], parent: 'rightClaw' },
    leftArm: { at: [0.08, 0.4, -0.5], parent: 'shell' },
    leftForearm: { at: [0.12, 0.3, -0.8], parent: 'shell' },
    leftClaw: { at: [WAITER_ARM.lower, 0, 0], parent: 'leftForearm' },
    leftPincer: { at: [0.29, 0, 0.1], parent: 'leftClaw' },
    cloth: { at: [WAITER_ARM.lower * 0.45, 0, 0], parent: 'leftForearm' },
    tray: { at: [0.2, 1.2, 0.85], parent: 'shell' },
    firstCup: { at: [0.13, 0.02, 0.08], parent: 'tray' },
    secondCup: { at: [-0.09, 0.02, 0.13], parent: 'tray' },
    thirdCup: { at: [-0.03, 0.02, -0.14], parent: 'tray' },
    rightTail: { at: [-0.28, 0.02, 0.13], parent: 'shell' },
    leftTail: { at: [-0.28, 0.02, -0.13], parent: 'shell' },
    ...legBones,
};

const paint = new THREE.Color();
const BELLY = mute(0xffb48a, 1, 1);
const DEEP = mute(0x6e1512, 1, 1);
const EYE = new THREE.Color(0xfffaf0);

const cache = new Map<number, { body: THREE.BufferGeometry; small: THREE.BufferGeometry }>();

/** His shapes, built once for each colour of his shell. `small` is too small to cast a shadow. */
export function getWaiterShapes(color: number) {
    const shapes = cache.get(color) ?? createWaiterShapes(color);
    cache.set(color, shapes);
    return shapes;
}

function createWaiterShapes(color: number) {
    const red = mute(color, 1, 1);
    const lit = mute(color, 1, 1.1);
    const body: BonePart<WaiterBone>[] = [];
    const small: BonePart<WaiterBone>[] = [];
    const add = (
        list: BonePart<WaiterBone>[],
        bone: WaiterBone,
        shape: THREE.BufferGeometry,
        by: Paint,
        shine = 0,
    ) => list.push({ bone, shape: finishShape(shape, by, shine) });
    /** The same on both sides, from what it is on the right one. */
    const addBoth = (
        list: BonePart<WaiterBone>[],
        [right, left]: readonly [WaiterBone, WaiterBone],
        create: () => THREE.BufferGeometry,
        by: Paint,
        shine = 0,
    ) => {
        add(list, right, create(), by, shine);
        list.push({ bone: left, shape: mirrorShape(finishShape(create(), by, shine)) });
    };
    const shell: Paint = (_corner, normal) =>
        paint
            .copy(red)
            .lerp(lit, ramp(normal.y, 0.2, 0.95))
            .lerp(BELLY, 0.75 * ramp(normal.y, -0.35, -0.9));
    const linen = litFromAbove(LINEN, LINEN, 0.3);
    const lapel: Paint = () => paint.copy(SLATE_LIT);

    // The upper half of his shell, which leans back, so that whoever is above him meets his face.
    add(
        body,
        'shell',
        createUpright(
            [
                [0.24, 0.02, 0.34, 0.3, 0.52],
                [0.44, 0.0, 0.36, 0.32, 0.62],
                [0.58, -0.02, 0.33, 0.31, 0.6],
                [0.74, -0.05, 0.24, 0.26, 0.44],
                [0.83, -0.07, 0.12, 0.16, 0.25],
            ],
            12,
            { end: 0.02 },
        ),
        shell,
        0.1,
    );
    // Its points, along the widest part of it.
    for (const [x, y, z, out, back] of [
        [0.16, 0.6, 0.5, 0.1, 0.02],
        [0.03, 0.56, 0.58, 0.13, -0.02],
        [-0.12, 0.52, 0.57, 0.12, -0.06],
    ] as const)
        addBoth(
            small,
            ['shell', 'shell'],
            () =>
                createLoft(
                    [
                        { at: [x, y - 0.02, z - 0.06], size: [0.06, 0.065] },
                        { at: [x + back * 0.4, y + 0.01, z], size: [0.045, 0.05] },
                    ],
                    { up: [0, 1, 0], sides: 4, end: out },
                ),
            shell,
            0.1,
        );

    // His coat, cut for a belly that comes first.
    add(
        body,
        'shell',
        createUpright(
            [
                [-0.22, 0.02, 0.2, 0.2, 0.28],
                [-0.1, 0.03, 0.36, 0.3, 0.46],
                [0.1, 0.04, 0.42, 0.35, 0.57],
                [0.3, 0.02, 0.38, 0.345, 0.62],
                [0.36, 0.01, 0.35, 0.33, 0.6],
            ],
            12,
            { start: 0.02, end: -0.02 },
        ),
        paintSlate,
    );
    // His shirt, wide at the collar and down to a point.
    add(
        body,
        'shell',
        createLoft(
            [
                { at: [0.36, -0.12, 0], size: [0.05, 0.04] },
                { at: [0.425, 0.08, 0], size: [0.06, 0.13] },
                { at: [0.37, 0.3, 0], size: [0.07, 0.23] },
                { at: [0.3, 0.44, 0], size: [0.07, 0.25] },
            ],
            { up: [1, 0, 0], sides: 6, start: 0.05, end: 0 },
        ),
        linen,
    );
    for (const [x, y] of [
        [0.49, 0.1],
        [0.462, 0.21],
    ] as const)
        add(small, 'shell', createLump([x, y, 0], 0.024, 4), () => paint.copy(INK));
    // His lapels, which part the white from the dark.
    addBoth(
        small,
        ['shell', 'shell'],
        () =>
            createLoft(
                [
                    { at: [0.43, -0.1, 0.05], size: [0.02, 0.02] },
                    { at: [0.43, 0.09, 0.17], size: [0.025, 0.06] },
                    { at: [0.355, 0.28, 0.28], size: [0.03, 0.09] },
                    { at: [0.27, 0.42, 0.33], size: [0.025, 0.05] },
                ],
                { up: [1, 0, 0], sides: 3, start: 0, end: 0 },
            ),
        lapel,
    );
    // The collar of his coat runs on around his back.
    add(
        body,
        'shell',
        createLoft(
            [-1.05, -0.7, -0.35, 0, 0.35, 0.7, 1.05].map((part) => {
                const around = Math.PI - part * 2.1;
                return {
                    at: [0.01 + Math.cos(around) * 0.345, 0.4, Math.sin(around) * 0.615],
                    size: [0.055, 0.035],
                    below: 0.12,
                };
            }),
            { sides: 4 },
        ),
        lapel,
    );
    // The wings of his collar, and a bow tie.
    addBoth(
        small,
        ['shell', 'shell'],
        () =>
            createLoft(
                [
                    { at: [0.41, 0.4, 0.03], size: [0.03, 0.05] },
                    { at: [0.36, 0.44, 0.17], size: [0.03, 0.06] },
                ],
                { sides: 4, start: 0, end: 0.12 },
            ),
        linen,
    );
    addBoth(
        small,
        ['shell', 'shell'],
        () =>
            createLoft(
                [
                    { at: [0.46, 0.355, 0], size: [0.035, 0.035] },
                    { at: [0.44, 0.36, 0.17], size: [0.085, 0.035] },
                ],
                { sides: 4, start: 0, end: 0 },
            ),
        () => paint.copy(INK),
    );
    // The tails of his coat, nearly upright, so they would be dark from above without a paler edge.
    addBoth(
        body,
        ['rightTail', 'leftTail'],
        () =>
            createLoft(
                [
                    { at: [0.02, 0.06, 0.02], size: [0.03, 0.15] },
                    { at: [-0.04, -0.26, 0.03], size: [0.025, 0.15] },
                    { at: [-0.08, -0.5, 0.05], size: [0.02, 0.11] },
                ],
                { up: [-1, 0, 0], sides: 4, end: 0.2 },
            ),
        (corner, normal) =>
            paint
                .copy(SLATE)
                .lerp(
                    SLATE_LIT,
                    Math.max(0.55 * ramp(normal.x, 0, -0.9), ramp(corner.y, -0.35, -0.7)),
                ),
    );

    // Two buttons above them.
    addBoth(
        small,
        ['shell', 'shell'],
        () => createLump([-0.33, 0.14, 0.1], 0.035, 4),
        () => paint.copy(BRASS),
    );

    // What he eats with looks like a moustache.
    addBoth(
        small,
        ['moustache', 'moustache'],
        () =>
            createLoft(
                [
                    { at: [0.03, 0.015, 0.0], size: [0.035, 0.035] },
                    { at: [0.035, -0.03, 0.12], size: [0.055, 0.04] },
                    { at: [0.0, -0.005, 0.24], size: [0.036, 0.034] },
                    { at: [-0.03, 0.08, 0.31], size: [0.02, 0.02] },
                ],
                { sides: 4, end: 0.05 },
            ),
        () => paint.copy(DEEP),
    );
    addBoth(
        body,
        ['rightEye', 'leftEye'],
        () =>
            createLoft(
                [
                    { at: [0, -0.04, 0], size: [0.045, 0.045] },
                    { at: [0.02, 0.26, 0], size: [0.03, 0.03] },
                ],
                { up: [1, 0, 0], sides: 5 },
            ),
        shell,
    );
    addBoth(
        body,
        ['rightEye', 'leftEye'],
        () => createLump([0.025, 0.33, 0], 0.105, 6),
        () => paint.copy(EYE),
        0.35,
    );
    // They look ahead and a little up, or nobody above would meet them.
    addBoth(
        small,
        ['rightEye', 'leftEye'],
        () => createLump([0.098, 0.358, -0.012], 0.05, 5),
        () => paint.copy(INK),
    );

    // His arms, each part along its own bone, and his claws, with a white cuff where they begin.
    const { upper, lower } = WAITER_ARM;
    addBoth(
        body,
        ['rightArm', 'leftArm'],
        () =>
            along([
                [-0.08, 0.07],
                [upper * 0.5, 0.085],
                [upper, 0.06],
            ]),
        shell,
        0.1,
    );
    addBoth(
        body,
        ['rightForearm', 'leftForearm'],
        () =>
            along([
                [-0.04, 0.062],
                [lower * 0.45, 0.075],
                [lower, 0.055],
            ]),
        shell,
        0.1,
    );
    addBoth(
        body,
        ['rightForearm', 'leftForearm'],
        () =>
            along(
                [
                    [lower * 0.68, 0.082],
                    [lower * 1.05, 0.095],
                    [lower * 1.06, 0.05],
                ],
                6,
            ),
        linen,
    );
    /** Pale at the tips, as those of crabs are. */
    const claw =
        (from: number, to: number): Paint =>
        (corner, normal, middle) =>
            shell(corner, normal, middle).lerp(LINEN, 0.75 * ramp(corner.x, from, to));
    addBoth(
        body,
        ['rightClaw', 'leftClaw'],
        () =>
            createLoft(
                [
                    { at: [0.0, 0, 0], size: [0.05, 0.05] },
                    { at: [0.1, 0, 0.005], size: [0.115, 0.17] },
                    { at: [0.25, 0, 0.02], size: [0.135, 0.22] },
                    { at: [0.36, 0, 0.12], size: [0.085, 0.11] },
                    { at: [0.47, 0, 0.15], size: [0.055, 0.062] },
                ],
                { sides: 6, start: 0, end: 0.09 },
            ),
        claw(0.36, 0.5),
        0.1,
    );
    addBoth(
        body,
        ['rightPincer', 'leftPincer'],
        () =>
            createLoft(
                [
                    { at: [-0.05, 0, 0], size: [0.07, 0.075] },
                    { at: [0.1, 0, -0.07], size: [0.065, 0.07] },
                    { at: [0.2, 0, -0.05], size: [0.042, 0.045] },
                ],
                { sides: 5, start: 0, end: 0.08 },
            ),
        claw(0.1, 0.25),
        0.1,
    );
    // Over his arm, and longer on the outside.
    add(
        body,
        'cloth',
        createLoft(
            [
                { at: [-0.01, -0.3, 0.12], size: [0.14, 0.022] },
                { at: [0, -0.02, 0.11], size: [0.13, 0.03] },
                { at: [0, 0.1, 0.0], size: [0.13, 0.03] },
                { at: [0, -0.02, -0.11], size: [0.13, 0.03] },
                { at: [0.01, -0.26, -0.13], size: [0.135, 0.025] },
                { at: [0.02, -0.5, -0.11], size: [0.17, 0.022] },
            ],
            { up: [1, 0, 0], sides: 4, start: 0, end: 0 },
        ),
        linen,
    );

    // The tray, and three cups that are always about to slide off.
    add(
        body,
        'tray',
        createUpright(
            [
                [0, 0, 0.32, 0.32, 0.32],
                [0.035, 0, 0.37, 0.37, 0.37],
            ],
            12,
            { start: 0, end: -0.02 },
        ),
        litFromAbove(SILVER, SILVER_LIT, 0.45),
        0.05,
    );
    for (const cup of ['firstCup', 'secondCup', 'thirdCup'] as const)
        for (const shape of createCup(0.105)) body.push({ bone: cup, shape });

    // His legs, thin and jointed, each in a shoe with a white spat.
    const { ankle } = WAITER_LEG;
    for (const { name } of WAITER_LEGS) {
        add(
            body,
            `${name}Thigh`,
            along(
                [
                    [-0.04, 0.058],
                    [WAITER_LEG.upper + 0.02, 0.042],
                ],
                4,
            ),
            shell,
            0.1,
        );
        add(
            body,
            `${name}Shin`,
            along(
                [
                    [-0.03, 0.03],
                    [WAITER_LEG.lower * 0.25, 0.046],
                    [WAITER_LEG.lower, 0.024],
                ],
                3,
            ),
            shell,
            0.1,
        );
        add(
            body,
            `${name}Foot`,
            createUpright(
                [
                    [-0.035, 0, 0.062, 0.05, 0.05],
                    [0.085, 0, 0.042, 0.042, 0.042],
                ],
                4,
            ),
            linen,
        );
        add(body, `${name}Foot`, createEveningShoe(ankle, 0.23), (_corner, normal) =>
            paint.copy(INK).lerp(SLATE_LIT, 0.8 * ramp(normal.y, 0.5, 0.95)),
        );
    }
    return { body: joinParts(body, WAITER_BONES), small: joinParts(small, WAITER_BONES) };
}
