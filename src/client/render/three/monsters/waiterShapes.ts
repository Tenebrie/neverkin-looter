import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import { createLoft, createUpright, mirrorShape, mute, ramp } from '../loftShapes.ts';
import { down } from './figureShapes.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { createLump, finishShape, joinParts } from './dockRig.ts';
import {
    along,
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

// A waiter 2.4 units tall, facing +x and standing on y = 0, its right at +z. He is slim and upright, in a tailcoat, and
// his head is a whole crab. A tray stands on his right claw, and a cloth hangs over his left arm.

export type WaiterBone =
    | 'hips'
    | 'chest'
    | 'crab'
    | 'rightEye'
    | 'leftEye'
    | 'rightClaw'
    | 'rightPincer'
    | 'leftClaw'
    | 'leftPincer'
    | 'rightLegs'
    | 'leftLegs'
    | 'rightArm'
    | 'rightForearm'
    | 'leftArm'
    | 'leftForearm'
    | 'cloth'
    | 'tray'
    | 'firstCup'
    | 'secondCup'
    | 'thirdCup'
    | 'rightTail'
    | 'leftTail'
    | 'rightThigh'
    | 'rightShin'
    | 'rightFoot'
    | 'leftThigh'
    | 'leftShin'
    | 'leftFoot';

export const WAITER_HEIGHT = 2.45;
export const WAITER_ARM = { upper: 0.31, lower: 0.31 };
export const WAITER_LEG = { upper: 0.47, lower: 0.47, ankle: 0.08 };
export const WAITER_FEET = { x: 0, z: 0.1 };

/** Out to one side at the back of the hips, where the tails of his coat begin. */
const TAIL = 0.075;
const LEG = 0.085;

export const WAITER_BONES: Record<WaiterBone, BoneSpot<WaiterBone>> = {
    hips: { at: [0, 1.01, 0] },
    chest: { at: [0, 0.1, 0], parent: 'hips' },
    crab: { at: [0.02, 0.7, 0], parent: 'chest' },
    rightEye: { at: [0.17, 0.13, 0.11], parent: 'crab' },
    leftEye: { at: [0.17, 0.13, -0.11], parent: 'crab' },
    rightClaw: { at: [0.06, 0.04, 0.34], parent: 'crab' },
    rightPincer: { at: [0.1, 0.42, 0.22], parent: 'rightClaw' },
    leftClaw: { at: [0.06, 0.04, -0.34], parent: 'crab' },
    leftPincer: { at: [0.1, 0.42, -0.22], parent: 'leftClaw' },
    rightLegs: { at: [-0.04, -0.03, 0.3], parent: 'crab' },
    leftLegs: { at: [-0.04, -0.03, -0.3], parent: 'crab' },
    // Both parts of an arm are aimed from the chest.
    rightArm: { at: [0, 0.46, 0.24], parent: 'chest' },
    rightForearm: { at: [0.1, 0.2, 0.3], parent: 'chest' },
    leftArm: { at: [0, 0.46, -0.24], parent: 'chest' },
    leftForearm: { at: [0.1, 0.2, -0.3], parent: 'chest' },
    cloth: { at: [WAITER_ARM.lower * 0.55, 0, 0], parent: 'leftForearm' },
    tray: { at: [0.3, 0.55, 0.5], parent: 'chest' },
    firstCup: { at: [0.13, 0.02, 0.08], parent: 'tray' },
    secondCup: { at: [-0.09, 0.02, 0.13], parent: 'tray' },
    thirdCup: { at: [-0.03, 0.02, -0.14], parent: 'tray' },
    rightTail: { at: [-0.1, 0.02, TAIL], parent: 'hips' },
    leftTail: { at: [-0.1, 0.02, -TAIL], parent: 'hips' },
    rightThigh: { at: [0, 0, LEG], parent: 'hips' },
    rightShin: { at: [0, -WAITER_LEG.upper, 0], parent: 'rightThigh' },
    rightFoot: { at: [0, -WAITER_LEG.lower, 0], parent: 'rightShin' },
    leftThigh: { at: [0, 0, -LEG], parent: 'hips' },
    leftShin: { at: [0, -WAITER_LEG.upper, 0], parent: 'leftThigh' },
    leftFoot: { at: [0, -WAITER_LEG.lower, 0], parent: 'leftShin' },
};

const paint = new THREE.Color();
const BELLY = mute(0xffb48a, 1, 1);
const DEEP = mute(0x8a1c14, 1, 1);
const EYE = new THREE.Color(0xfffaf0);

const cache = new Map<number, { body: THREE.BufferGeometry; small: THREE.BufferGeometry }>();

/** His shapes, built once for each colour of his crab. `small` is too small to cast a shadow. */
export function getWaiterShapes(color: number) {
    const shapes = cache.get(color) ?? createWaiterShapes(color);
    cache.set(color, shapes);
    return shapes;
}

function createWaiterShapes(color: number) {
    const red = mute(color, 1, 1);
    const lit = mute(color, 1, 1.22);
    const body: BonePart<WaiterBone>[] = [];
    const small: BonePart<WaiterBone>[] = [];
    const add = (
        list: BonePart<WaiterBone>[],
        bone: WaiterBone,
        shape: THREE.BufferGeometry,
        by: Paint,
        shine = 0,
    ) => list.push({ bone, shape: finishShape(shape, by, shine) });
    const shell: Paint = (_corner, normal) =>
        paint
            .copy(red)
            .lerp(lit, ramp(normal.y, 0.2, 0.95))
            .lerp(BELLY, 0.75 * ramp(normal.y, -0.35, -0.9));
    const linen = litFromAbove(LINEN, LINEN, 0.3);

    // His coat: narrow at the waist, and square at the shoulders.
    add(
        body,
        'chest',
        createUpright(
            [
                [-0.17, 0, 0.12, 0.12, 0.15],
                [0.02, 0, 0.115, 0.11, 0.14],
                [0.26, 0.01, 0.15, 0.13, 0.2],
                [0.44, 0, 0.14, 0.14, 0.27],
                [0.53, 0, 0.09, 0.1, 0.17],
            ],
            10,
            { end: 0.02 },
        ),
        paintSlate,
    );
    // His shirt and waistcoat, wide at the collar and down to a point.
    add(
        body,
        'chest',
        createLoft(
            [
                { at: [0.112, -0.13, 0], size: [0.03, 0.05] },
                { at: [0.112, 0.02, 0], size: [0.035, 0.085] },
                { at: [0.148, 0.27, 0], size: [0.035, 0.115] },
                { at: [0.13, 0.45, 0], size: [0.035, 0.12] },
                { at: [0.075, 0.55, 0], size: [0.03, 0.07] },
            ],
            { up: [1, 0, 0], sides: 4, start: 0.06, end: 0 },
        ),
        linen,
    );
    // His lapels, which part the white from the dark.
    const createLapel = () =>
        createLoft(
            [
                { at: [0.15, 0.06, 0.07], size: [0.012, 0.012] },
                { at: [0.165, 0.27, 0.11], size: [0.014, 0.045] },
                { at: [0.145, 0.42, 0.13], size: [0.014, 0.05] },
                { at: [0.075, 0.55, 0.085], size: [0.014, 0.025] },
            ],
            { up: [1, 0, 0], sides: 3, start: 0, end: 0 },
        );
    const lapel: Paint = () => paint.copy(SLATE_LIT);
    add(small, 'chest', createLapel(), lapel);
    small.push({ bone: 'chest', shape: mirrorShape(finishShape(createLapel(), lapel)) });
    // A high collar, and a bow tie.
    add(
        body,
        'chest',
        createUpright(
            [
                [0.52, 0, 0.1, 0.09, 0.1],
                [0.66, 0.01, 0.115, 0.1, 0.12],
            ],
            7,
            { end: -0.03 },
        ),
        linen,
    );
    for (const side of [-1, 1])
        add(
            small,
            'chest',
            createLoft(
                [
                    { at: [0.125, 0.545, 0], size: [0.018, 0.018] },
                    { at: [0.125, 0.545, side * 0.1], size: [0.05, 0.025] },
                ],
                { sides: 4, start: 0, end: 0 },
            ),
            () => paint.copy(INK),
        );

    // His hips, and the two tails of his coat.
    add(
        body,
        'hips',
        createUpright(
            [
                [-0.12, 0, 0.1, 0.11, 0.15],
                [0.02, 0, 0.12, 0.125, 0.16],
            ],
            8,
        ),
        paintSlate,
    );
    const createTail = () =>
        createLoft(
            [
                { at: [0.02, 0.05, 0.01], size: [0.025, 0.085] },
                { at: [-0.03, -0.25, 0.02], size: [0.02, 0.1] },
                { at: [-0.05, -0.55, 0.03], size: [0.016, 0.085] },
            ],
            { up: [-1, 0, 0], sides: 4, end: 0.26 },
        );
    // Nearly upright, so it would be dark from above without a paler edge.
    const tail: Paint = (corner, normal) =>
        paint
            .copy(SLATE)
            .lerp(SLATE_LIT, Math.max(0.55 * ramp(normal.x, 0, -0.9), ramp(corner.y, -0.4, -0.8)));
    add(body, 'rightTail', createTail(), tail);
    body.push({ bone: 'leftTail', shape: mirrorShape(finishShape(createTail(), tail)) });

    // The crab. Wide, and flat like a hat.
    add(
        body,
        'crab',
        createUpright(
            [
                [-0.1, 0.01, 0.1, 0.1, 0.15],
                [-0.03, 0, 0.23, 0.19, 0.35],
                [0.04, 0, 0.26, 0.22, 0.42],
                [0.13, -0.02, 0.19, 0.19, 0.3],
                [0.17, -0.03, 0.1, 0.11, 0.17],
            ],
            10,
            { end: 0.01 },
        ),
        shell,
        0.1,
    );
    // What it eats with looks like a moustache.
    for (const side of [-1, 1])
        add(
            small,
            'crab',
            createLoft(
                [
                    { at: [0.272, 0.012, side * 0.01], size: [0.026, 0.02] },
                    { at: [0.27, -0.025, side * 0.085], size: [0.034, 0.022] },
                    { at: [0.25, 0.0, side * 0.16], size: [0.022, 0.018] },
                    { at: [0.24, 0.06, side * 0.2], size: [0.012, 0.012] },
                ],
                { sides: 3, end: 0.02 },
            ),
            () => paint.copy(DEEP),
        );
    for (const [bone, side] of [
        ['rightEye', 1],
        ['leftEye', -1],
    ] as const) {
        add(
            body,
            bone,
            createLoft(
                [
                    { at: [0, -0.02, 0], size: [0.03, 0.03] },
                    { at: [0.015, 0.13, 0], size: [0.022, 0.022] },
                ],
                { up: [1, 0, 0], sides: 5 },
            ),
            shell,
        );
        add(body, bone, createLump([0.02, 0.18, 0], 0.075, 7), () => paint.copy(EYE), 0.35);
        // They look ahead and a little up, or nobody above would meet them.
        add(small, bone, createLump([0.072, 0.2, side * -0.008], 0.036, 5), () => paint.copy(INK));
    }

    const both = (
        parts: readonly (readonly [
            right: WaiterBone,
            left: WaiterBone,
            create: () => THREE.BufferGeometry,
            by: Paint,
            shine?: number,
        ])[],
    ) => {
        for (const [right, left, create, by, shine] of parts) {
            add(body, right, create(), by, shine);
            body.push({ bone: left, shape: mirrorShape(finishShape(create(), by, shine)) });
        }
    };
    const crabLeg = (ahead: number, reach: number, low: number) => () =>
        createLoft(
            [
                { at: [ahead * 0.3, 0, 0], size: [0.032, 0.032] },
                { at: [ahead * 0.8, 0.05, reach * 0.65], size: [0.036, 0.034] },
                { at: [ahead, low * 0.4, reach], size: [0.026, 0.026] },
            ],
            { up: [1, 0, 0], sides: 4, end: 0.16 },
        );
    both([
        [
            'rightClaw',
            'leftClaw',
            () =>
                createLoft(
                    [
                        { at: [0, 0, -0.03], size: [0.05, 0.05] },
                        { at: [0.03, 0.03, 0.22], size: [0.058, 0.058] },
                        { at: [0.06, 0.15, 0.33], size: [0.052, 0.052] },
                        { at: [0.06, 0.22, 0.33], size: [0.06, 0.06] },
                    ],
                    { up: [1, 0, 0], sides: 5 },
                ),
            shell,
            0.1,
        ],
        [
            'rightClaw',
            'leftClaw',
            () =>
                createLoft(
                    [
                        { at: [0.06, 0.19, 0.33], size: [0.05, 0.06] },
                        { at: [0.08, 0.32, 0.32], size: [0.1, 0.16] },
                        { at: [0.09, 0.43, 0.31], size: [0.09, 0.15] },
                        { at: [0.11, 0.55, 0.38], size: [0.055, 0.07] },
                        { at: [0.13, 0.66, 0.34], size: [0.035, 0.042] },
                    ],
                    { up: [1, 0, 0], sides: 6, start: 0, end: 0.1 },
                ),
            shell,
            0.1,
        ],
        [
            'rightPincer',
            'leftPincer',
            () =>
                createLoft(
                    [
                        { at: [0, -0.03, 0.02], size: [0.045, 0.05] },
                        { at: [0.01, 0.09, -0.04], size: [0.045, 0.05] },
                        { at: [0.03, 0.18, -0.01], size: [0.03, 0.032] },
                    ],
                    { up: [1, 0, 0], sides: 5, start: 0, end: 0.08 },
                ),
            shell,
            0.1,
        ],
        ['rightLegs', 'leftLegs', crabLeg(0.12, 0.27, -0.3), shell],
        ['rightLegs', 'leftLegs', crabLeg(-0.05, 0.32, -0.34), shell],
        ['rightLegs', 'leftLegs', crabLeg(-0.22, 0.25, -0.28), shell],
    ]);

    // His arms, each part along its own bone, with a cuff and a small claw for a hand.
    const { upper, lower } = WAITER_ARM;
    for (const side of ['right', 'left'] as const) {
        const [arm, forearm] = [`${side}Arm`, `${side}Forearm`] as const;
        add(
            body,
            arm,
            along([
                [-0.05, 0.05],
                [0.03, 0.078],
                [upper, 0.052],
            ]),
            paintSlate,
        );
        add(
            body,
            forearm,
            along([
                [-0.03, 0.05],
                [lower * 0.72, 0.045],
            ]),
            paintSlate,
        );
        add(
            body,
            forearm,
            along([
                [lower * 0.72, 0.05],
                [lower * 0.88, 0.054],
            ]),
            linen,
        );
        for (const finger of [-1, 1])
            add(
                body,
                forearm,
                createLoft(
                    [
                        { at: [lower * 0.86, 0, 0], size: [0.035, 0.03] },
                        { at: [lower * 1.02, 0.01, finger * 0.05], size: [0.034, 0.032] },
                    ],
                    { sides: 4, end: 0.1 },
                ),
                shell,
                0.1,
            );
    }
    // Over his arm, and longer on the outside.
    for (const [side, long] of [
        [-1, 0.42],
        [1, 0.27],
    ] as const)
        add(
            body,
            'cloth',
            createLoft(
                [
                    { at: [0, 0.055, 0], size: [0.1, 0.014] },
                    { at: [0, 0.03, side * 0.06], size: [0.105, 0.016] },
                    { at: [0.005, -long * 0.5, side * 0.085], size: [0.095, 0.014] },
                    { at: [0.01, -long, side * 0.08], size: [0.115, 0.014] },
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
                [-0.02, 0, 0.12, 0.12, 0.12],
                [0, 0, 0.32, 0.32, 0.32],
                [0.035, 0, 0.37, 0.37, 0.37],
            ],
            12,
            { end: -0.02 },
        ),
        litFromAbove(SILVER, SILVER_LIT, 0.45),
        0.05,
    );
    for (const cup of ['firstCup', 'secondCup', 'thirdCup'] as const)
        for (const shape of createCup(0.105)) body.push({ bone: cup, shape });

    // His legs, long and stiff.
    const { ankle } = WAITER_LEG;
    for (const side of ['right', 'left'] as const) {
        const limb = (rings: Parameters<typeof down>[0]) =>
            createLoft(down(rings), { up: [1, 0, 0], sides: 6 });
        add(
            body,
            `${side}Thigh`,
            limb([
                [0.02, 0.085, 0.075],
                [-WAITER_LEG.upper, 0.058, 0.055],
            ]),
            paintSlate,
        );
        add(
            body,
            `${side}Shin`,
            limb([
                [0.02, 0.06, 0.056],
                [-WAITER_LEG.lower + 0.02, 0.046, 0.044],
            ]),
            paintSlate,
        );
        add(body, `${side}Foot`, createEveningShoe(ankle, 0.27), (_corner, normal) =>
            paint.copy(INK).lerp(SLATE_LIT, 0.8 * ramp(normal.y, 0.5, 0.95)),
        );
    }
    return { body: joinParts(body, WAITER_BONES), small: joinParts(small, WAITER_BONES) };
}
