import * as THREE from 'three/webgpu';
import type { Paint } from '../loftShapes.ts';
import { createLoft, createUpright, mirrorShape, mute, placeShape, ramp } from '../loftShapes.ts';
import { createTinShape } from '../tinShape.ts';
import type { BonePart, BoneSpot } from './dockRig.ts';
import { createLump, finishShape, joinParts } from './dockRig.ts';
import type { Place } from './monsterShapes.ts';

// A small vending machine, 1.35 units tall with the tin on its head, facing +x and standing on y = 0. It has become
// round, like an egg or a penguin. Behind its window, where the drinks were, is one large eye. Its flaps have
// become flippers, and it stands on two short pegs.

export type VendlingBone =
    | 'body'
    | 'pupil'
    | 'upperLid'
    | 'lowerLid'
    | 'hat'
    | 'hatch'
    | 'rightFlipper'
    | 'leftFlipper'
    | 'rightLeg'
    | 'leftLeg';

export const VENDLING_HEIGHT = 1.35;

/** Its window: where its middle is, and how far it reaches up and to the side. */
const EYE = { at: [0.425, 0.53, -0.07] as Place, high: 0.29, wide: 0.235 };

export const VENDLING_BONES: Record<VendlingBone, BoneSpot<VendlingBone>> = {
    body: { at: [0, 0.24, 0] },
    pupil: { at: [EYE.at[0] + 0.055, EYE.at[1], EYE.at[2]], parent: 'body' },
    // From the edges of the window, so that they shut by growing towards its middle.
    upperLid: { at: [EYE.at[0] + 0.04, EYE.at[1] + EYE.high, EYE.at[2]], parent: 'body' },
    lowerLid: { at: [EYE.at[0] + 0.04, EYE.at[1] - EYE.high, EYE.at[2]], parent: 'body' },
    hat: { at: [-0.04, 0.88, 0.05], parent: 'body' },
    hatch: { at: [0.36, 0.19, 0], parent: 'body' },
    rightFlipper: { at: [-0.02, 0.6, 0.38], parent: 'body' },
    leftFlipper: { at: [-0.02, 0.6, -0.38], parent: 'body' },
    rightLeg: { at: [0.02, 0.3, 0.17] },
    leftLeg: { at: [0.02, 0.3, -0.17] },
};

const paint = new THREE.Color();
const FRAME = new THREE.Color(0x232326);
const SHADE = mute(0x9a948a, 0.8, 1);
const IRIS = mute(0xcdf0b0, 1, 1);
const DEEP = mute(0x7fb27a, 1, 1);
const PUPIL = new THREE.Color(0x101614);
const SCREEN = mute(0x6fd6c4, 0.9, 0.9);
const BUTTON = mute(0xc9a45a, 0.9, 1);

const plain =
    (color: THREE.Color, dark = 0.3): Paint =>
    (_corner, normal) =>
        paint.copy(color).multiplyScalar(1 - dark * ramp(normal.y, 0.1, -0.9));

/** An oval plate that faces +x. */
const createPlate = (
    [x, y, z]: Place,
    [thick, high, wide]: Place,
    { sides = 10, edge = 0.9 }: { sides?: number; edge?: number } = {},
): THREE.BufferGeometry =>
    createLoft(
        [
            { at: [x, y, z], size: [high, wide] },
            { at: [x + thick, y, z], size: [high * edge, wide * edge] },
        ],
        { up: [0, 1, 0], sides, end: 0 },
    );

const cache = new Map<number, { body: THREE.BufferGeometry; small: THREE.BufferGeometry }>();

/** Its shapes, built once for each colour of its case. `small` is too small to cast a shadow. */
export function getVendlingShapes(color: number) {
    const shapes = cache.get(color) ?? createVendlingShapes(color);
    cache.set(color, shapes);
    return shapes;
}

function createVendlingShapes(color: number) {
    const shell = mute(color, 0.9, 1);
    const body: BonePart<VendlingBone>[] = [];
    const small: BonePart<VendlingBone>[] = [];
    /** Pale metal, darker where it looks down and towards its feet, where the water stood. */
    const metal: Paint = (corner, normal) =>
        paint
            .copy(shell)
            .lerp(SHADE, 0.55 * ramp(corner.y, 0.32, 0.02) + 0.3 * ramp(normal.x, 0, -1))
            .multiplyScalar(1 - 0.35 * ramp(normal.y, 0, -0.95));

    body.push({
        bone: 'body',
        shape: finishShape(
            createUpright(
                [
                    [0, 0, 0.26, 0.25, 0.27],
                    [0.12, 0, 0.37, 0.35, 0.39],
                    [0.42, 0, 0.43, 0.41, 0.45],
                    [0.66, 0, 0.4, 0.38, 0.41],
                    [0.82, -0.01, 0.29, 0.29, 0.3],
                    [0.9, -0.02, 0.16, 0.17, 0.17],
                ],
                9,
                { start: 0, end: 0 },
            ),
            metal,
            0,
            0.06,
        ),
    });
    const [x, y, z] = EYE.at;
    const frame = createPlate([x - 0.13, y, z], [0.15, EYE.high + 0.055, EYE.wide + 0.055]);
    body.push({ bone: 'body', shape: finishShape(frame, plain(FRAME, 0.1)) });
    small.push(
        {
            bone: 'body',
            shape: finishShape(
                createPlate([x + 0.005, y, z], [0.02, EYE.high, EYE.wide]),
                (corner) =>
                    paint
                        .copy(IRIS)
                        .lerp(
                            DEEP,
                            ramp(Math.hypot((corner.y - y) * 0.75, corner.z - z), 0.1, 0.22),
                        ),
                0.75,
            ),
        },
        {
            bone: 'pupil',
            shape: finishShape(
                createPlate([-0.024, 0, 0], [0.012, 0.17, 0.115], { sides: 8 }),
                () => paint.copy(DEEP),
                0.45,
            ),
        },
        {
            bone: 'pupil',
            shape: finishShape(createPlate([-0.01, 0, 0], [0.012, 0.135, 0.06], { sides: 6 }), () =>
                paint.copy(PUPIL),
            ),
        },
        // A spark, without which it would look at nobody.
        {
            bone: 'pupil',
            shape: finishShape(
                createLump([0.008, 0.065, 0.045], 0.028, 4),
                () => paint.set(0xffffff),
                1,
            ),
        },
    );
    // Its lids are the shutters that were let down at night. At rest they are as large as the whole window.
    const createLid = (side: 1 | -1) =>
        createLoft(
            [1, 0.62, 0.3, 0].map((part) => {
                const wide =
                    EYE.wide * 1.06 * Math.sqrt(Math.max(0.12, 1 - (1 - (1 - part) * 1) ** 2));
                return {
                    at: [0, -side * EYE.high * (1 - part), 0] as const,
                    size: [0.018, wide] as const,
                };
            }),
            { up: [1, 0, 0], sides: 4, start: 0, end: 0 },
        );
    for (const [bone, side] of [
        ['upperLid', 1],
        ['lowerLid', -1],
    ] as const)
        body.push({ bone, shape: finishShape(createLid(side), plain(SHADE, 0.2)) });

    // Beside its eye, what one used to press.
    const panel = placeShape(
        createLoft(
            [
                { at: [-0.05, 0, 0], size: [0.085, 0.07] },
                { at: [0.035, 0, 0], size: [0.075, 0.06] },
            ],
            { up: [0, 1, 0], angles: [0.78, 2.36, 3.92, 5.5], end: 0 },
        ),
        [0.31, 0.55, 0.285],
        [0, -0.72, 0],
    );
    body.push({ bone: 'body', shape: finishShape(panel, plain(FRAME, 0.1)) });
    small.push({
        bone: 'body',
        shape: finishShape(
            createLump([0.342, 0.565, 0.312], 0.035, 4),
            () => paint.copy(SCREEN),
            0.7,
        ),
    });
    for (const [at, size] of [
        [[0.345, 0.4, 0.275], 0.036],
        [[0.325, 0.3, 0.27], 0.03],
    ] as const)
        small.push({
            bone: 'body',
            shape: finishShape(createLump([...at], size, 5), plain(BUTTON)),
        });
    // Where the tins come out.
    body.push({
        bone: 'hatch',
        shape: finishShape(
            createLoft(
                [
                    { at: [0.02, -0.035, -0.17], size: [0.07, 0.05] },
                    { at: [0.02, -0.035, 0.17], size: [0.07, 0.05] },
                ],
                { up: [0, 1, 0], angles: [0.78, 2.36, 3.92, 5.5], start: 0, end: 0 },
            ),
            plain(FRAME, 0.1),
        ),
    });

    body.push({ bone: 'hat', shape: createTinShape(0.24) });
    const createFlipper = () =>
        finishShape(
            createLoft(
                [
                    { at: [0, 0.06, 0], size: [0.1, 0.035] },
                    { at: [0, -0.14, 0.06], size: [0.15, 0.04] },
                    { at: [-0.02, -0.38, 0.09], size: [0.1, 0.03] },
                ],
                { up: [1, 0, 0], sides: 6, start: 0.03, end: 0.09 },
            ),
            metal,
        );
    body.push({ bone: 'rightFlipper', shape: createFlipper() });
    body.push({ bone: 'leftFlipper', shape: mirrorShape(createFlipper()) });
    // It holds one that nobody has bought.
    body.push({
        bone: 'leftFlipper',
        shape: placeShape(createTinShape(0.24), [0.16, -0.3, -0.12], [0.3, 0, -0.35]),
    });
    for (const bone of ['rightLeg', 'leftLeg'] as const)
        body.push({
            bone,
            shape: finishShape(
                createUpright(
                    [
                        [-0.3, 0.03, 0.035, 0.035, 0.035],
                        [-0.02, 0, 0.1, 0.1, 0.1],
                        [0.06, 0, 0.1, 0.1, 0.1],
                    ],
                    5,
                    { start: 0, end: 0 },
                ),
                plain(FRAME, 0.1),
            ),
        });
    return { body: joinParts(body, VENDLING_BONES), small: joinParts(small, VENDLING_BONES) };
}
