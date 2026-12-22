import type * as THREE from 'three/webgpu';
import {
    BRASS,
    color,
    createBand,
    createTube,
    darken,
    LEATHER,
} from '../garments/garmentShapes.ts';
import { createBlade, createKnob, createLoft, paintShape } from '../loftShapes.ts';
import type { Garment } from '../personShapes.ts';
import { paintHair } from './headShapes.ts';

// What only the curio dealer has: an elf's ears, hair to the waist, a loupe, and lights of their own.

/** Long, out and back, seen from above on both sides of the head. Each has a few rings in it. */
export const createLongEars = (skin: THREE.Color, ring: THREE.Color) =>
    [-1, 1].flatMap((side) => [
        paintShape(
            createBlade([0, -0.005, side * 0.125], [-0.11, 0.1, side * 0.36], 0.055, [
                0.8,
                0,
                side * 0.5,
            ]),
            () => skin,
        ),
        ...[0.35, 0.55].map((part) =>
            paintShape(
                createKnob(
                    [-0.11 * part, -0.045 + 0.105 * part, side * (0.125 + 0.235 * part)],
                    0.014,
                ),
                () => ring,
            ),
        ),
    ]);

/** Tied behind the head, and down to the waist. In the space of the hair, which swings. */
export const createLongTail = (one: THREE.Color, tie: THREE.Color) => [
    paintShape(
        createLoft(
            [
                { at: [-0.02, 0.06, 0], size: [0.04, 0.045] },
                { at: [-0.1, 0.07, 0], size: [0.05, 0.055] },
                { at: [-0.16, -0.03, 0], size: [0.055, 0.075] },
                { at: [-0.17, -0.2, 0], size: [0.05, 0.08] },
                { at: [-0.15, -0.38, 0], size: [0.035, 0.055] },
            ],
            { up: [1, 0.2, 0], sides: 7, start: 0, end: 0.12 },
        ),
        paintHair(one),
    ),
    paintShape(createKnob([-0.07, 0.07, 0], 0.056, 0.056, 7), () => tie),
];

/** A jeweller's glass over the right eye, on a strap. */
export const createLoupe = (glass: THREE.Color) => [
    createBand(0.075, 0.018, [0.176, 0.166, 0.172], LEATHER, 11).translate(-0.015, 0, 0),
    ...(
        [
            [0.13, 0.215, 0.046, 0.038, BRASS],
            [0.212, 0.219, 0.029, 0.029, glass],
        ] as const
    ).map(([from, to, wide, narrow, one]) =>
        paintShape(
            createLoft(
                [
                    { at: [from, 0.018, 0.06], size: [narrow, narrow] },
                    { at: [to, 0.018, 0.062], size: [wide, wide] },
                ],
                { sides: 8, start: 0, end: 0 },
            ),
            () => one,
        ),
    ),
];

/** From the left shoulder to the right hip: where it is, and the light that hangs there. */
const CHARMS = [
    [0.137, 0.47, -0.12, 0x8fe8d0],
    [0.166, 0.405, -0.075, 0xffa0c8],
    [0.17, 0.34, -0.02, 0xa8c8ff],
    [0.162, 0.275, 0.035, 0xffb070],
    [0.155, 0.21, 0.08, 0xc8a0ff],
] as const;

/** A strap across a coat, with small lights that were part of other things once. */
export const charmStrap: Garment = {
    slot: 'waist',
    add: {
        chest: [
            paintShape(
                createLoft(
                    [
                        { at: [0.09, 0.545, -0.145], size: [0.012, 0.026] },
                        ...CHARMS.map(([x, y, z]) => ({
                            at: [x, y, z] as const,
                            size: [0.012, 0.026] as const,
                        })),
                        { at: [0.12, 0.15, 0.125], size: [0.012, 0.026] },
                    ],
                    { up: [1, 0, 0], sides: 4, start: 0, end: 0 },
                ),
                () => LEATHER,
            ),
        ],
    },
    shine: {
        chest: CHARMS.map(([x, y, z, hex]) =>
            paintShape(createKnob([x + 0.018, y, z], 0.017, 0.017, 5), () => color(hex)),
        ),
    },
};

/** A marble in a claw of brass, at the fingertips. It is brighter than any paint. */
export const createMarble = (one: THREE.Color) => [
    createTube(
        [
            [0.01, 0.055, 0.01, 0.01, 0.01],
            [0.045, 0.055, 0.03, 0.03, 0.03],
        ],
        5,
        () => BRASS,
        { start: 0.01, end: 0 },
    ),
    createTube(
        [
            [0.04, 0.055, 0.032, 0.032, 0.032],
            [0.075, 0.055, 0.05, 0.05, 0.05],
            [0.11, 0.055, 0.032, 0.032, 0.032],
        ],
        6,
        // Half of it is darker, so that one sees it turn.
        (_corner, normal) => (normal.x > 0 ? one : darken(one, 0.45)),
        { start: 0.015, end: 0.015 },
    ),
];
