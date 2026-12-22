import * as THREE from 'three/webgpu';
import type { Paint, Ring } from '../loftShapes.ts';
import { createBlade, createLoft, createUpright, mute, placeShape, ramp } from '../loftShapes.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { createLump, finishShape, finishStripes, joinParts } from './dockRig.ts';
import type { Place } from './monsterShapes.ts';

// A dockworker 1.3 units tall, facing +x and standing on y = 0, his right at +z. He drowned on a
// night shift and never clocked out: a woollen hat that someone knitted, a moustache, a striped shirt, and
// his lunch tin, which he still looks after. The arm that worked the crane has become its hook.

export type DockworkerBone =
    | 'hips'
    | 'head'
    | 'hat'
    | 'hookArm'
    | 'hookElbow'
    | 'hook'
    | 'arm'
    | 'elbow'
    | 'tin'
    | 'leftLeg'
    | 'rightLeg';

export const DOCKWORKER_HEIGHT = 1.3;

export const DOCKWORKER_BONES: Record<DockworkerBone, BoneSpot<DockworkerBone>> = {
    hips: { at: [-0.04, 0.4, 0] },
    head: { at: [0.25, 0.58, -0.02], parent: 'hips' },
    hat: { at: [0.07, 0.08, 0], parent: 'head' },
    // The heavy side hangs lower.
    hookArm: { at: [0.08, 0.45, 0.28], parent: 'hips' },
    hookElbow: { at: [0, -0.27, 0], parent: 'hookArm' },
    hook: { at: [0, -0.29, 0], parent: 'hookElbow' },
    arm: { at: [0.1, 0.48, -0.25], parent: 'hips' },
    elbow: { at: [0, -0.19, 0], parent: 'arm' },
    tin: { at: [0, -0.2, 0], parent: 'elbow' },
    leftLeg: { at: [-0.03, 0.42, -0.14] },
    rightLeg: { at: [-0.03, 0.42, 0.14] },
};

const paint = new THREE.Color();
const SKIN = mute(0x8fae9c, 0.8, 1);
const SWOLLEN = mute(0x5f8f80, 0.9, 1);
const CREAM = mute(0xd8c49a, 0.9, 0.84);
const STRIPE = mute(0x3f5f7c, 0.9, 1);
const TROUSERS = mute(0x7c6248, 0.9, 1.05);
const BOOT = mute(0x5a4a42, 1, 1);
const STEEL = mute(0xc4d4dc, 0.8, 1.05);
const RUST = mute(0x9a5230, 0.9, 1);
const HAIR = mute(0xb8ab94, 0.7, 1);
const TIN = mute(0x3f9088, 0.8, 1);
const BARNACLE = mute(0xd8d2c0, 0.6, 1);
const EYE = new THREE.Color(0xffe6a8);
const DARK = new THREE.Color(0x1c1816);

/** One colour, darker where it looks down. */
const plain =
    (color: THREE.Color, dark = 0.35): Paint =>
    (_corner, normal) =>
        paint.copy(color).multiplyScalar(1 - dark * ramp(normal.y, 0.1, -0.9));

const cache = new Map<number, { body: THREE.BufferGeometry; small: THREE.BufferGeometry }>();

/** His shapes, built once for each colour of hat. `small` is too small to cast a shadow. */
export function getDockworkerShapes(hat: number) {
    const shapes = cache.get(hat) ?? createDockworkerShapes(hat);
    cache.set(hat, shapes);
    return shapes;
}

/** His back, from his hips up over the hump to his neck, in the space of his hips. */
const BACK: readonly (readonly [
    x: number,
    y: number,
    back: number,
    front: number,
    side: number,
])[] = [
    [-0.01, -0.03, 0.17, 0.17, 0.19],
    [0, 0.09, 0.2, 0.22, 0.23],
    [-0.01, 0.2, 0.21, 0.22, 0.25],
    [0, 0.31, 0.22, 0.19, 0.27],
    [0.04, 0.42, 0.22, 0.17, 0.28],
    [0.11, 0.51, 0.19, 0.16, 0.25],
    [0.2, 0.56, 0.12, 0.13, 0.16],
];

function createTorso(): THREE.BufferGeometry {
    const shape = createLoft(
        BACK.map(([x, y, back, front, side]) => ({
            at: [x, y, 0],
            size: [back, side],
            below: front,
        })),
        { up: [-1, 0, 0], sides: 9, start: 0.02, end: 0.02 },
    );
    return finishStripes(shape, 9, (ring, corner, normal) =>
        paint
            .copy(ring === 0 ? TROUSERS : ring % 2 === 1 ? CREAM : STRIPE)
            .multiplyScalar(1 - 0.4 * ramp(normal.y, 0, -0.8) - 0.25 * ramp(corner.y, 0.08, -0.03)),
    );
}

/** The crane's hook, from the wrist down along -y, its point towards -x. */
function createHook(): THREE.BufferGeometry {
    const around = 0.26;
    const neck = 0.18;
    const rings: Ring[] = [
        { at: [0, 0.02, 0], size: [0.07, 0.07] },
        { at: [0, -0.09, 0], size: [0.06, 0.06] },
    ];
    const turns = 8;
    for (let index = 0; index <= turns; index++) {
        const part = index / turns;
        const angle = -part * Math.PI * 1.2;
        // Thickest at the bottom, where it carries, and thin at the point.
        const thick = 0.06 + 0.055 * Math.sin(Math.min(1, part * 1.25) * Math.PI) - 0.025 * part;
        rings.push({
            at: [-around + around * Math.cos(angle), -neck + around * Math.sin(angle), 0],
            size: [thick * 0.85, thick],
        });
    }
    return finishShape(
        createLoft(rings, { up: [0, 0, 1], sides: 6, start: 0, end: 0.17 }),
        (corner, normal, middle) => {
            paint.copy(STEEL).lerp(RUST, ramp(corner.y, -0.2, -0.02) * 0.85);
            // Worn bright inside, where the ropes ran.
            if (Math.hypot(middle.x + around, middle.y + neck) < around - 0.03)
                paint.multiplyScalar(1.2);
            return paint.multiplyScalar(1 - 0.2 * ramp(normal.y, 0, -1));
        },
        0,
        0.06,
    );
}

function createDockworkerShapes(hatColor: number) {
    const wool = mute(hatColor, 0.85, 0.92);
    const body: BonePart<DockworkerBone>[] = [];
    const small: BonePart<DockworkerBone>[] = [];
    const add = (
        list: BonePart<DockworkerBone>[],
        bone: DockworkerBone,
        shape: THREE.BufferGeometry,
        by: Paint,
        shine = 0,
    ) => list.push({ bone, shape: finishShape(shape, by, shine) });

    body.push({ bone: 'hips', shape: createTorso() });

    // His head: a heavy jaw, a big nose, tired eyes and a moustache that has given up.
    add(
        body,
        'head',
        createUpright(
            [
                [-0.13, 0.08, 0.1, 0.1, 0.1],
                [-0.04, 0.07, 0.16, 0.14, 0.155],
                [0.1, 0.07, 0.15, 0.15, 0.155],
            ],
            8,
            { start: 0.03 },
        ),
        (corner, normal) =>
            paint
                .copy(SKIN)
                .multiplyScalar(
                    1 - 0.35 * ramp(normal.y, 0, -0.9) - 0.2 * ramp(corner.y, 0.02, 0.09),
                ),
    );
    add(small, 'head', createLump([0.25, -0.02, 0], 0.052), plain(mute(0xb88a80, 0.9, 1)));
    for (const side of [-1, 1]) {
        add(
            small,
            'head',
            createBlade([0.23, -0.055, side * 0.01], [0.2, -0.17, side * 0.17], 0.055, [1, 0.5, 0]),
            plain(HAIR),
        );
        add(small, 'head', createLump([0.215, 0.035, side * 0.072], 0.024, 4), () => EYE, 1.1);
        add(small, 'head', createLump([0.06, -0.01, side * 0.17], 0.04, 4), plain(SKIN));
    }

    // The hat, a size too small, with a roll and a bobble.
    add(
        body,
        'hat',
        createUpright(
            [
                [-0.045, 0, 0.17, 0.17, 0.17],
                [-0.02, 0, 0.19, 0.19, 0.19],
                [0.035, 0, 0.19, 0.19, 0.19],
                [0.045, 0, 0.165, 0.165, 0.165],
                [0.12, -0.02, 0.13, 0.13, 0.13],
            ],
            8,
            { start: 0, end: 0.045 },
        ),
        (_corner, normal, middle) =>
            paint
                .copy(wool)
                .multiplyScalar(
                    (middle.y < 0.04 ? 1.18 : 0.88) * (1 - 0.3 * ramp(normal.y, 0, -1)),
                ),
    );
    add(small, 'hat', createLump([-0.05, 0.19, 0.01], 0.058), plain(CREAM));

    // The arm that became a hook: a burst sleeve, swollen and grown over, down to the steel.
    add(
        body,
        'hookArm',
        createLoft(
            [
                { at: [0, 0.07, -0.05], size: [0.12, 0.11] },
                { at: [0, -0.05, 0.02], size: [0.15, 0.14] },
                { at: [0, -0.15, 0], size: [0.16, 0.15] },
                { at: [0, -0.17, 0], size: [0.12, 0.12] },
                { at: [0, -0.29, 0], size: [0.13, 0.13] },
            ],
            { up: [1, 0, 0], sides: 7, start: 0.05 },
        ),
        (_corner, normal, middle) =>
            paint
                .copy(middle.y < -0.15 ? SWOLLEN : middle.y < -0.05 ? STRIPE : CREAM)
                .multiplyScalar(1 - 0.35 * ramp(normal.y, 0, -0.9)),
    );
    add(
        body,
        'hookElbow',
        createLoft(
            [
                { at: [0, 0.07, 0], size: [0.12, 0.12] },
                { at: [0, -0.06, 0], size: [0.175, 0.165] },
                { at: [0, -0.18, 0], size: [0.17, 0.16] },
                { at: [0, -0.27, 0], size: [0.1, 0.1] },
            ],
            { up: [1, 0, 0], sides: 7, start: 0.05, end: 0.03 },
        ),
        (corner, normal) =>
            paint
                .copy(SWOLLEN)
                .lerp(RUST, ramp(corner.y, -0.17, -0.28) * 0.9)
                .multiplyScalar(1 - 0.3 * ramp(normal.y, 0, -0.9)),
    );
    for (const [y, turn, size] of [
        [-0.03, 0.2, 0.04],
        [-0.11, 1.0, 0.05],
        [-0.15, 0.1, 0.034],
    ] as const) {
        const out: Place = [Math.cos(turn) * 0.15, y, Math.sin(turn) * 0.15];
        const tip: Place = [Math.cos(turn) * 0.21, y, Math.sin(turn) * 0.21];
        add(
            small,
            'hookElbow',
            createLoft(
                [
                    { at: out, size: [size, size] },
                    { at: tip, size: [size * 0.6, size * 0.6] },
                ],
                { sides: 5, end: -0.02 },
            ),
            (corner) =>
                paint
                    .copy(BARNACLE)
                    .multiplyScalar(Math.hypot(corner.x, corner.z) < 0.195 ? 0.7 : 1),
        );
    }
    body.push({ bone: 'hook', shape: createHook() });

    // The arm that is still his, and the tin in its hand.
    add(
        body,
        'arm',
        createLoft(
            [
                { at: [0, 0.05, 0.05], size: [0.08, 0.08] },
                { at: [0, -0.04, 0], size: [0.09, 0.09] },
                { at: [0, -0.2, 0], size: [0.07, 0.07] },
            ],
            { up: [1, 0, 0], sides: 6, start: 0.04, end: 0.03 },
        ),
        (_corner, _normal, middle) => paint.copy(middle.y > -0.04 ? CREAM : STRIPE),
    );
    add(
        body,
        'elbow',
        createLoft(
            [
                { at: [0, 0.02, 0], size: [0.055, 0.055] },
                { at: [0, -0.13, 0], size: [0.05, 0.05] },
                { at: [0, -0.18, 0], size: [0.07, 0.06] },
            ],
            { up: [1, 0, 0], sides: 6, start: 0.03, end: 0.06 },
        ),
        plain(SKIN),
    );
    const box = createLoft(
        [
            { at: [0, -0.22, 0], size: [0.075, 0.135] },
            { at: [0, -0.09, 0], size: [0.075, 0.135] },
            { at: [0, -0.055, 0], size: [0.045, 0.11] },
        ],
        {
            up: [0, 0, 1],
            angles: [0.6, Math.PI - 0.6, Math.PI + 0.6, -0.6],
            start: 0,
            end: 0,
        },
    );
    // Dented at the corners, so that it is wider than its rings say.
    add(body, 'tin', placeShape(box, [0, 0, 0], [0, 0, 0], [1.2, 1, 1.2]), (corner, normal) =>
        paint
            .copy(TIN)
            .multiplyScalar((corner.y > -0.1 ? 1.25 : 1) * (1 - 0.3 * ramp(normal.y, 0, -0.9))),
    );
    add(
        small,
        'tin',
        createLoft(
            [
                { at: [-0.06, -0.06, 0], size: [0.012, 0.012] },
                { at: [-0.05, 0, 0], size: [0.012, 0.012] },
                { at: [0.05, 0, 0], size: [0.012, 0.012] },
                { at: [0.06, -0.06, 0], size: [0.012, 0.012] },
            ],
            { up: [0, 0, 1], sides: 3 },
        ),
        () => DARK,
    );

    // Short legs in rolled trousers, and boots that still hold water.
    for (const bone of ['leftLeg', 'rightLeg'] as const) {
        add(
            body,
            bone,
            createUpright(
                [
                    [-0.24, 0.01, 0.105, 0.1, 0.1],
                    [-0.19, 0.01, 0.11, 0.105, 0.105],
                    [0.04, 0, 0.12, 0.12, 0.125],
                ],
                6,
                { start: 0, end: 0.03 },
            ),
            (_corner, normal, middle) =>
                paint
                    .copy(TROUSERS)
                    .multiplyScalar(
                        (middle.y < -0.19 ? 1.35 : 1) * (1 - 0.3 * ramp(normal.y, 0, -1)),
                    ),
        );
        add(
            body,
            bone,
            createUpright(
                [
                    [-0.42, 0.05, 0.17, 0.12, 0.105],
                    [-0.35, 0.05, 0.16, 0.12, 0.105],
                    [-0.28, 0.01, 0.09, 0.085, 0.085],
                    [-0.2, 0.01, 0.08, 0.08, 0.08],
                ],
                7,
                { start: 0 },
            ),
            plain(BOOT),
        );
    }
    return { body: joinParts(body, DOCKWORKER_BONES), small: joinParts(small, DOCKWORKER_BONES) };
}
