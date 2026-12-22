import * as THREE from 'three/webgpu';
import {
    BRASS,
    color,
    createBand,
    createBlock,
    createSkirtRows,
    createTube,
    darken,
    FLAT,
    IRON,
    paintPlain,
} from '../garments/garmentShapes.ts';
import { createKnob, createLoft, paintShape, placeShape } from '../loftShapes.ts';
import type { Garment } from '../personShapes.ts';
import { paintHair } from './headShapes.ts';

// What only the tailor has: hair like a spool of thread, and a dress that nobody else could have made.

const paint = new THREE.Color();
const STEEL = color(0xb4b6bc);

/** Hair wound up into a tower, a little to the back, with two needles through it. */
export function createSpoolHair(one: THREE.Color, heads: readonly [THREE.Color, THREE.Color]) {
    const turns = [
        [0.15, 0.135],
        [0.205, 0.15],
        [0.26, 0.142],
        [0.315, 0.115],
    ] as const;
    return [
        ...turns.map(([y, wide]) =>
            createTube(
                [
                    [y - 0.03, -0.035 - y * 0.12, wide * 0.86, wide * 0.86, wide * 0.86],
                    [y, -0.035 - y * 0.12, wide, wide, wide],
                    [y + 0.03, -0.035 - y * 0.12, wide * 0.86, wide * 0.86, wide * 0.86],
                ],
                10,
                paintHair(one),
                { start: 0, end: 0.012 },
            ),
        ),
        ...[-1, 1].flatMap((side, index) => {
            const [from, to] = [
                [-0.02, 0.17, side * 0.19],
                [-0.1, 0.4, side * -0.19],
            ] as const;
            return [
                paintShape(
                    createLoft(
                        [
                            { at: from, size: [0.008, 0.008] },
                            { at: to, size: [0.011, 0.011] },
                        ],
                        { sides: 5, start: 0.03, end: 0 },
                    ),
                    () => STEEL,
                ),
                paintShape(createKnob(to, 0.032), paintPlain(heads[index] ?? STEEL)),
            ];
        }),
    ];
}

/** Painted lips, and a reel of gold thread at each ear. */
export const createFinery = (lips: THREE.Color) => [
    createBlock([0.137, -0.1, 0], [0.018, 0.018, 0.052], lips, [0, 0, -0.25]),
    ...[-1, 1].map((side) =>
        createTube(
            [
                [-0.105, 0, 0.024, 0.024, 0.024],
                [-0.092, 0, 0.013, 0.013, 0.013],
                [-0.068, 0, 0.013, 0.013, 0.013],
                [-0.055, 0, 0.024, 0.024, 0.024],
            ],
            6,
            () => BRASS,
        ).translate(0, 0, side * 0.162),
    ),
];

/** Off the shoulder and full, with a frill where it ends. */
export const createPuffSleeve = (one: THREE.Color, frill: THREE.Color) => [
    createTube(
        [
            [-0.21, 0, 0.066, 0.066, 0.066],
            [-0.14, 0, 0.104, 0.104, 0.1],
            [-0.03, 0, 0.11, 0.11, 0.104],
            [0.03, 0, 0.066, 0.066, 0.064],
        ],
        8,
        paintPlain(one),
        { start: 0.015, end: 0 },
    ),
    createTube(
        [
            [0.025, 0, 0.062, 0.062, 0.06],
            [0.06, 0, 0.086, 0.086, 0.082],
        ],
        8,
        paintPlain(frill),
        { start: 0, end: -0.02 },
    ),
];

/** A measuring tape around the neck, whose ends hang down in front, one lower than the other. */
export const createTape = (one: THREE.Color) =>
    [-1, 1].map((side) => {
        const end = side < 0 ? 0.25 : 0.325;
        return paintShape(
            createLoft(
                [
                    { at: [-0.075, 0.59, 0], size: [0.012, 0.024] },
                    { at: [-0.02, 0.6, side * 0.078], size: [0.012, 0.024] },
                    { at: [0.085, 0.545, side * 0.085], size: [0.012, 0.024] },
                    { at: [0.158, 0.42, side * 0.082], size: [0.012, 0.024] },
                    { at: [0.16, 0.37, side * 0.08], size: [0.012, 0.024] },
                    { at: [0.158, end, side * 0.082], size: [0.012, 0.024] },
                ],
                { up: [0.8, 0.6, 0], angles: FLAT, start: 0, end: 0 },
            ),
            paintPlain(one),
        );
    });

/** Two skirts: a striped one to the ankles, and one over it that is cut in scallops and opens in front. */
export const createGrandSkirt = (
    one: THREE.Color,
    trim: THREE.Color,
    stripe: THREE.Color,
): Garment => ({
    slot: 'legs',
    cloth: [
        {
            ...{ from: 0, to: Math.PI * 2, columns: 20 },
            rows: createSkirtRows(0.96, 0.25),
            stiffness: 1.4,
            paint: (column, row, isInside) =>
                paint
                    .copy(row === 5 || column % 2 === 0 ? trim : stripe)
                    .multiplyScalar(isInside ? 0.45 : 1),
        },
        {
            ...{ from: 0.42, to: Math.PI * 2 - 0.42, columns: 21 },
            rows: createSkirtRows(0.66, 0.27, 0.03),
            // Longer behind her.
            hem: (around) => -0.06 * Math.cos(around) + 0.035 * Math.abs(Math.sin(around * 5)),
            stiffness: 1.4,
            paint: (column, row, isInside) =>
                isInside
                    ? paint.copy(trim).multiplyScalar(0.55)
                    : paint
                          .copy(row === 5 ? trim : one)
                          .multiplyScalar(row !== 5 && column % 2 === 0 ? 0.86 : 1),
        },
    ],
});

/** A sash, with a bow behind, and scissors on a ribbon at the right. */
export const createScissorSash = (one: THREE.Color): Garment => ({
    slot: 'waist',
    add: {
        hips: [
            createBand(0.165, 0.06, [0.15, 0.142, 0.182], one),
            ...[-1, 1].flatMap((side) => [
                // A loop of the bow, and the end that hangs from it.
                paintShape(
                    createLoft(
                        [
                            { at: [-0.15, 0.17, 0], size: [0.024, 0.02] },
                            { at: [-0.19, 0.215, side * 0.11], size: [0.07, 0.035] },
                            { at: [-0.185, 0.2, side * 0.18], size: [0.05, 0.02] },
                        ],
                        { sides: 6, start: 0, end: 0.01 },
                    ),
                    paintPlain(one),
                ),
                createBlock([-0.215, 0.04, side * 0.055], [0.014, 0.24, 0.06], darken(one, 0.85), [
                    side * -0.2,
                    0,
                    -0.3,
                ]),
            ]),
            ...[-1, 1].flatMap((side) => {
                const blade = createBlock([0, -0.05, 0], [0.018, 0.13, 0.01], STEEL);
                const grip = createBlock([0, 0.045, 0], [0.034, 0.05, 0.014], IRON);
                return [blade, grip].map((shape) =>
                    placeShape(shape, [0.08, 0.05, 0.225], [-0.25, 0, side * 0.24]),
                );
            }),
        ],
    },
});

/** Over the palm, and down from it in folds. */
export const createClothInHand = (one: THREE.Color, edge: THREE.Color) =>
    [-0.075, -0.025, 0.025, 0.075].map((z, index) =>
        paintShape(
            createLoft(
                [
                    { at: [-0.02, 0.03, z], size: [0.012, 0.036] },
                    { at: [0.12, 0.045, z], size: [0.012, 0.036] },
                    { at: [0.18, 0, z * 1.1], size: [0.012, 0.038] },
                    { at: [0.19 + (index % 2) * 0.02, -0.17, z * 1.25], size: [0.012, 0.042] },
                    { at: [0.2 + (index % 2) * 0.02, -0.2, z * 1.25], size: [0.012, 0.042] },
                ],
                { up: [0.5, 1, 0], angles: FLAT, start: 0, end: 0 },
            ),
            (_corner, _normal, middle) =>
                middle.y < -0.171 ? edge : paint.copy(one).multiplyScalar(index % 2 ? 0.85 : 1),
        ),
    );

/** Where the thread leaves the needle, ahead of the hand. */
export const NEEDLE_EYE = 0.085;

/** A needle ahead of the hand, and 1 m of thread along y, to be sized to wherever it ends. */
export const createNeedle = (thread: THREE.Color) => [
    createBlock([NEEDLE_EYE + 0.045, 0, 0], [0.12, 0.03, 0.009], STEEL),
    createTube(
        [
            [0, NEEDLE_EYE, 0.005, 0.005, 0.005],
            [1, NEEDLE_EYE, 0.005, 0.005, 0.005],
        ],
        4,
        () => thread,
    ),
];
