import * as THREE from 'three/webgpu';
import type { Paint, Ring } from '../loftShapes.ts';
import { createLoft, createUpright, mirrorShape, mute, placeShape, ramp } from '../loftShapes.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { finishShape, joinParts } from './dockRig.ts';
import type { Place } from './monsterShapes.ts';

// A shop's display figure 1.8 units tall, facing +x and standing on y = 0, its right at +z. It has
// no legs: under its hem there is only the pole of its stand. Its plastic has cracked, its joints
// are bare, and from both of its arms hang bags that it never got to pay for.

export type BrowserBone =
    | 'stand'
    | 'hips'
    | 'chest'
    | 'head'
    | 'rightArm'
    | 'rightElbow'
    | 'rightHand'
    | 'rightBag'
    | 'rightPurse'
    | 'leftArm'
    | 'leftElbow'
    | 'leftHand'
    | 'leftBag';

export const BROWSER_HEIGHT = 1.8;

/** How long the arm is above the elbow, and below it. */
const ARM = { upper: 0.36, lower: 0.34 };

export const BROWSER_BONES: Record<BrowserBone, BoneSpot<BrowserBone>> = {
    stand: { at: [0, 0, 0] },
    hips: { at: [0, 0.72, 0], parent: 'stand' },
    chest: { at: [0, 0.31, 0], parent: 'hips' },
    head: { at: [0.02, 0.41, 0], parent: 'chest' },
    rightArm: { at: [0, 0.3, 0.27], parent: 'chest' },
    rightElbow: { at: [0, -ARM.upper, 0], parent: 'rightArm' },
    rightHand: { at: [0, -ARM.lower, 0], parent: 'rightElbow' },
    // They hang in the crook of its arms, where one carries what is too heavy for the hands.
    rightBag: { at: [0, -0.07, 0.01], parent: 'rightElbow' },
    rightPurse: { at: [0, -0.18, 0.01], parent: 'rightElbow' },
    leftArm: { at: [0, 0.3, -0.27], parent: 'chest' },
    leftElbow: { at: [0, -ARM.upper, 0], parent: 'leftArm' },
    leftHand: { at: [0, -ARM.lower, 0], parent: 'leftElbow' },
    leftBag: { at: [0, -0.1, -0.01], parent: 'leftElbow' },
};

/** The bones that hold what it carries. */
export const BROWSER_BAGS = ['rightBag', 'rightPurse', 'leftBag'] as const;

const paint = new THREE.Color();
const PLASTIC = mute(0xe9dcc4, 1, 0.98);
const GRIME = mute(0x8d8a72, 0.8, 0.95);
const JOINT = new THREE.Color(0x1d1c20);
const IRON = new THREE.Color(0x2b2b31);
const HOLLOW = new THREE.Color(0x08080a);
const CRACK = new THREE.Color(0x3c3630);
const OLIVE = mute(0x6d6844, 0.9, 1);
const TAN = mute(0xb08458, 0.85, 1);
const LEATHER = mute(0x6b3c30, 0.85, 1);
const COAL = new THREE.Color(0x2e2a30);
const BRASS = mute(0xc9a45a, 0.9, 1);

/** Its plastic: darker where it looks down, and grimy towards the hem, where the water stood. */
const plastic: Paint = (_corner, normal) =>
    paint
        .copy(PLASTIC)
        .lerp(GRIME, 0.35 * ramp(normal.y, 0.2, -1))
        .multiplyScalar(1 - 0.3 * ramp(normal.y, 0, -0.9));

const plain =
    (color: THREE.Color, dark = 0.3): Paint =>
    (_corner, normal) =>
        paint.copy(color).multiplyScalar(1 - dark * ramp(normal.y, 0.1, -0.9));

/** Corners of a box as a ring of a loft, a little off square so that it looks filled. */
const BOX = [0.66, Math.PI - 0.66, Math.PI + 0.66, -0.66] as const;

/** Rings straight down an arm: how far down, and how thick. */
const down = (rings: readonly (readonly [y: number, thick: number, wide?: number])[]): Ring[] =>
    rings.map(([y, thick, wide = thick]) => ({ at: [0, y, 0], size: [thick, wide] }));

/** A thin crack, as a line through these points, just above the plastic. */
const createCrack = (points: readonly Place[], out: Place): THREE.BufferGeometry =>
    createLoft(
        points.map((at, index) => ({
            at,
            size: [0.004, index === 0 || index === points.length - 1 ? 0.002 : 0.009],
        })),
        { up: out, sides: 4 },
    );

/** A bag that hangs from the origin by two handles. */
function createBag(
    {
        top,
        height,
        depth,
        width,
        slack,
    }: Readonly<Record<'top' | 'height' | 'depth' | 'width' | 'slack', number>>,
    body: Paint,
    strap: Paint,
): THREE.BufferGeometry[] {
    const sack = createLoft(
        [
            { at: [0, -top - height, 0], size: [depth * 1.15, width * 1.1] },
            { at: [0, -top - height * 0.35, 0], size: [depth * 1.05, width * 1.04] },
            { at: [0, -top, 0], size: [depth * slack, width] },
        ],
        { up: [0, 0, 1], angles: BOX, start: 0, end: -0.02 },
    );
    const handles = [-1, 1].map((side) =>
        createLoft(
            [
                { at: [-width * 0.42, -top - 0.03, side * depth * 0.6], size: [0.008, 0.013] },
                { at: [-width * 0.2, -top * 0.3, side * 0.012], size: [0.008, 0.013] },
                { at: [0, 0.03, 0], size: [0.008, 0.013] },
                { at: [width * 0.2, -top * 0.3, side * 0.012], size: [0.008, 0.013] },
                { at: [width * 0.42, -top - 0.03, side * depth * 0.6], size: [0.008, 0.013] },
            ],
            { up: [0, 0, 1], sides: 3 },
        ),
    );
    return [finishShape(sack, body), ...handles.map((handle) => finishShape(handle, strap))];
}

let shapes: { body: THREE.BufferGeometry; small: THREE.BufferGeometry } | undefined;

/** Its shapes, built once. `small` is too small to cast a shadow. */
export const getBrowserShapes = () => (shapes ??= createBrowserShapes());

function createBrowserShapes() {
    const body: BonePart<BrowserBone>[] = [];
    const small: BonePart<BrowserBone>[] = [];
    const add = (
        list: BonePart<BrowserBone>[],
        bone: BrowserBone,
        shape: THREE.BufferGeometry,
        by: Paint,
    ) => list.push({ bone, shape: finishShape(shape, by) });

    // The stand: a flat plate, and a pole up into its hem.
    add(
        body,
        'stand',
        createUpright(
            [
                [0, 0, 0.27, 0.27, 0.27],
                [0.035, 0, 0.25, 0.25, 0.25],
                [0.05, 0, 0.09, 0.09, 0.09],
                [0.1, 0, 0.032, 0.032, 0.032],
                [0.8, 0, 0.032, 0.032, 0.032],
            ],
            8,
        ),
        (_corner, normal) => paint.copy(IRON).multiplyScalar(normal.y > 0.7 ? 1.5 : 1),
    );

    // The hips of a figure for skirts: flared, cut off flat, and hollow underneath.
    add(
        body,
        'hips',
        createUpright(
            [
                [-0.1, -0.01, 0.2, 0.21, 0.27],
                [0.04, -0.01, 0.19, 0.2, 0.25],
                [0.16, 0, 0.13, 0.13, 0.17],
                [0.2, 0, 0.1, 0.1, 0.125],
            ],
            9,
            { start: -0.05 },
        ),
        (corner, normal, middle) => {
            if (normal.y < -0.7 || middle.y < -0.1) return paint.copy(JOINT);
            plastic(corner, normal, middle);
            return paint.lerp(GRIME, 0.4 * ramp(corner.y, 0.02, -0.1));
        },
    );
    add(
        body,
        'hips',
        createUpright(
            [
                [0.18, 0, 0.085, 0.085, 0.1],
                [0.25, 0, 0.095, 0.095, 0.11],
                [0.32, 0, 0.08, 0.08, 0.095],
            ],
            7,
        ),
        plain(JOINT, 0),
    );
    add(
        small,
        'hips',
        createCrack(
            [
                [0.135, 0.15, 0.08],
                [0.165, 0.08, 0.095],
                [0.178, 0.045, 0.07],
                [0.192, -0.08, 0.1],
            ],
            [0.9, 0.2, 0.35],
        ),
        () => CRACK,
    );

    // The chest: narrow at the waist, and broad and square at the shoulders.
    add(
        body,
        'chest',
        createUpright(
            [
                [-0.02, 0, 0.1, 0.1, 0.13],
                [0.09, 0.01, 0.14, 0.12, 0.17],
                [0.22, 0.02, 0.165, 0.13, 0.215],
                [0.32, 0, 0.12, 0.13, 0.225],
                [0.37, 0, 0.07, 0.08, 0.11],
            ],
            9,
            { start: 0, end: 0.01 },
        ),
        plastic,
    );
    add(
        small,
        'chest',
        createCrack(
            [
                [0.135, 0.31, -0.1],
                [0.178, 0.23, -0.06],
                [0.17, 0.17, -0.09],
                [0.158, 0.1, -0.04],
            ],
            [1, 0.15, -0.2],
        ),
        () => CRACK,
    );
    add(
        small,
        'chest',
        createCrack(
            [
                [0.178, 0.23, -0.06],
                [0.186, 0.22, 0.02],
                [0.172, 0.17, 0.07],
            ],
            [1, 0.1, 0.1],
        ),
        () => CRACK,
    );

    // The neck, and a long, empty head with two large hollows to look with.
    add(
        body,
        'chest',
        createUpright(
            [
                [0.35, 0.005, 0.06, 0.06, 0.065],
                [0.46, 0.03, 0.05, 0.05, 0.05],
            ],
            7,
        ),
        plain(JOINT, 0),
    );
    add(
        body,
        'head',
        createUpright(
            [
                [0.015, 0.06, 0.05, 0.05, 0.05],
                [0.11, 0.05, 0.115, 0.1, 0.095],
                [0.25, 0.03, 0.15, 0.15, 0.135],
                [0.36, 0.01, 0.12, 0.145, 0.12],
                [0.41, 0, 0.06, 0.08, 0.065],
            ],
            8,
            { start: 0.02, end: 0.015 },
        ),
        plastic,
    );
    for (const side of [-1, 1]) {
        // As flat as a sticker, turned to the side as far as the face is there.
        const eye = createLoft(
            [
                { at: [0, 0, 0], size: [0.092, 0.054] },
                { at: [0.018, 0, 0], size: [0.084, 0.047] },
            ],
            { up: [0, 1, 0], sides: 8, end: -0.008 },
        );
        placeShape(eye, [0.15, 0.225, side * 0.058], [0, -side * 0.36, side * 0.1 - 0.1]);
        add(small, 'head', eye, () => HOLLOW);
    }
    add(
        small,
        'head',
        createCrack(
            [
                [0.02, 0.39, 0.075],
                [0.07, 0.33, 0.115],
                [0.09, 0.27, 0.118],
            ],
            [0.5, 0.4, 0.8],
        ),
        () => CRACK,
    );

    // Its arms, built for the right side.
    const sides = [
        ['rightArm', 'rightElbow', 'rightHand', (shape: THREE.BufferGeometry) => shape],
        ['leftArm', 'leftElbow', 'leftHand', mirrorShape],
    ] as const;
    for (const [arm, elbow, hand, turn] of sides) {
        const joint = (y: number, size: number) =>
            createLoft(
                down([
                    [y + size * 0.7, size * 0.75],
                    [y, size],
                    [y - size * 0.7, size * 0.75],
                ]),
                {
                    up: [1, 0, 0],
                    sides: 6,
                    start: size * 0.3,
                    end: size * 0.3,
                },
            );
        const add2 = (bone: BrowserBone, shape: THREE.BufferGeometry, by: Paint) =>
            body.push({ bone, shape: turn(finishShape(shape, by)) });
        add2(arm, joint(0, 0.085), plain(JOINT, 0));
        add2(
            arm,
            createLoft(
                down([
                    [-0.05, 0.062],
                    [-0.14, 0.07],
                    [-0.32, 0.05],
                ]),
                { up: [1, 0, 0], sides: 6, start: 0, end: 0 },
            ),
            plastic,
        );
        add2(elbow, joint(0, 0.056), plain(JOINT, 0));
        add2(
            elbow,
            createLoft(
                down([
                    [-0.04, 0.052],
                    [-0.13, 0.058],
                    [-0.31, 0.036],
                ]),
                { up: [1, 0, 0], sides: 6, start: 0, end: 0 },
            ),
            plastic,
        );
        add2(hand, joint(0, 0.034), plain(JOINT, 0));
        // A palm, and stiff fingers, as if it was just about to take something from a rack.
        add2(
            hand,
            createLoft(
                down([
                    [-0.02, 0.03, 0.022],
                    [-0.1, 0.05, 0.024],
                    [-0.12, 0.045, 0.02],
                ]),
                { up: [1, 0, 0], sides: 5, start: 0, end: 0 },
            ),
            plastic,
        );
        for (const [x, lean] of [
            [-0.032, -0.012],
            [0, 0],
            [0.032, 0.014],
        ] as const)
            add2(
                hand,
                createLoft(
                    [
                        { at: [x, -0.11, 0], size: [0.014, 0.014] },
                        { at: [x + lean, -0.165, -0.004], size: [0.013, 0.013] },
                    ],
                    { up: [1, 0, 0], sides: 4, end: 0.05 },
                ),
                plastic,
            );
    }

    // What it carries: a tote, a bag for the evening, and a satchel with a flap.
    const bag = (bone: BrowserBone, parts: readonly THREE.BufferGeometry[]) => {
        for (const shape of parts) body.push({ bone, shape });
    };
    bag(
        'rightBag',
        createBag(
            { top: 0.24, height: 0.34, depth: 0.19, width: 0.3, slack: 0.45 },
            (_corner, normal, middle) =>
                paint
                    .copy(middle.y < -0.5 || normal.x > 0.75 ? TAN : OLIVE)
                    .multiplyScalar(1 - 0.35 * ramp(normal.y, 0.1, -0.9)),
            plain(TAN),
        ),
    );
    bag(
        'rightPurse',
        createBag(
            { top: 0.17, height: 0.2, depth: 0.1, width: 0.19, slack: 0.6 },
            plain(COAL),
            plain(COAL),
        ),
    );
    bag(
        'leftBag',
        createBag(
            { top: 0.22, height: 0.28, depth: 0.17, width: 0.27, slack: 0.8 },
            plain(LEATHER),
            plain(LEATHER),
        ),
    );
    add(
        body,
        'leftBag',
        createLoft(
            [
                { at: [0, -0.2, -0.06], size: [0.02, 0.28] },
                { at: [0, -0.25, -0.16], size: [0.02, 0.285] },
                { at: [0, -0.38, -0.2], size: [0.014, 0.22] },
            ],
            { up: [0, 0.4, -1], sides: 4, start: 0, end: 0 },
        ),
        (_corner, normal) =>
            paint.copy(LEATHER).multiplyScalar(1.35 - 0.3 * ramp(normal.y, 0.1, -0.9)),
    );
    add(
        small,
        'leftBag',
        createLoft(
            [
                { at: [0, -0.34, -0.2], size: [0.028, 0.02] },
                { at: [0, -0.34, -0.225], size: [0.022, 0.022] },
            ],
            { up: [0, 1, 0], sides: 4, end: 0.004 },
        ),
        plain(BRASS),
    );
    return { body: joinParts(body, BROWSER_BONES), small: joinParts(small, BROWSER_BONES) };
}
