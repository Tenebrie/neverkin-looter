import * as THREE from 'three/webgpu';
import {
    createBand,
    createBlock,
    createTube,
    darken,
    paintPlain,
    SQUARE,
} from '../garments/garmentShapes.ts';
import type { Paint } from '../loftShapes.ts';
import { createKnob, createLoft, paintShape, ramp } from '../loftShapes.ts';

// Hair, hats and glasses, in the space of a head: its middle is at 0, the crown at 0.17 and the chin at
// -0.17. It looks along x, where the face is 0.15 away, with the eyes at a height of 0.02. The sides
// are 0.145 away, along z.

const paint = new THREE.Color();

/** Lighter above than below. */
export const paintHair =
    (one: THREE.Color): Paint =>
    (_corner, normal) =>
        paint.copy(one).multiplyScalar(0.62 + 0.38 * ramp(normal.y, -0.7, 0.5));

/** Hair close to the head. `low` is how far down it goes at the back. */
export const createHairCap = (one: THREE.Color, { low = -0.13 } = {}) =>
    createTube(
        [
            [low, -0.08, 0.02, 0.08, 0.11],
            [-0.04, -0.06, 0.055, 0.12, 0.158],
            // Behind the forehead here and in front of it above, which makes the hairline.
            [0.062, -0.035, 0.1, 0.15, 0.168],
            [0.092, -0.033, 0.182, 0.15, 0.163],
            [0.13, -0.03, 0.155, 0.146, 0.148],
            [0.178, -0.03, 0.095, 0.105, 0.105],
        ],
        10,
        paintHair(one),
        { start: 0.01, end: 0.025 },
    );

/** A knot of hair, wherever it sits. */
export const createBun = (
    one: THREE.Color,
    at: readonly [number, number, number],
    radius: number,
) => paintShape(createKnob(at, radius, radius, 7), paintHair(one));

/** From ear to ear around the jaw. `long` is how far it hangs below the chin. */
export const createBeard = (one: THREE.Color, long = 0.05) =>
    createTube(
        [
            [-0.17 - long, 0.07, 0.03, 0.03, 0.035],
            [-0.15, 0.05, 0.095, 0.06, 0.09],
            [-0.095, 0.01, 0.148, 0.05, 0.126],
            [-0.03, -0.01, 0.12, 0.04, 0.143],
        ],
        9,
        paintHair(one),
        { start: 0.02, end: 0 },
    );

/** Two tips that droop, or rise with a negative `droop`. */
export const createMoustache = (one: THREE.Color, long = 0.075, droop = 0.03) =>
    [-1, 1].map((side) =>
        paintShape(
            createLoft(
                [
                    { at: [0.15, -0.077, side * 0.004], size: [0.02, 0.016] },
                    { at: [0.148, -0.083, side * long * 0.55], size: [0.02, 0.016] },
                    { at: [0.12, -0.08 - droop, side * long], size: [0.01, 0.01] },
                ],
                { up: [0, 1, 0], sides: 5, start: 0, end: 0.02 },
            ),
            paintHair(one),
        ),
    );

/** Round, with rims. `lens` is the colour of the glass. */
export const createGlasses = (
    rim: THREE.Color,
    lens: THREE.Color,
    at: readonly [number, number] = [0.16, 0.016],
) => [
    ...[-1, 1].flatMap((side) =>
        [
            { radius: 0.044, from: 0, one: rim },
            { radius: 0.034, from: 0.006, one: lens },
        ].map(({ radius, from, one }) =>
            paintShape(
                createLoft(
                    [
                        { at: [at[0] + from - 0.008, at[1], side * 0.06], size: [radius, radius] },
                        { at: [at[0] + from, at[1], side * 0.06], size: [radius, radius] },
                    ],
                    { sides: 8, start: 0, end: 0 },
                ),
                () => one,
            ),
        ),
    ),
    createBlock([at[0], at[1] + 0.008, 0], [0.01, 0.01, 0.04], rim),
    ...[-1, 1].map((side) =>
        createBlock([at[0] - 0.09, at[1] + 0.01, side * 0.135], [0.17, 0.01, 0.01], rim, [
            0,
            side * 0.24,
            0,
        ]),
    ),
];

/** A stiff cap with a peak and a band, as conductors wear. */
export const createPeakedCap = (one: THREE.Color, band: THREE.Color) => [
    createTube(
        [
            [0.09, -0.025, 0.172, 0.16, 0.166],
            [0.145, -0.025, 0.174, 0.162, 0.168],
            [0.2, -0.02, 0.215, 0.185, 0.2],
            [0.225, -0.025, 0.16, 0.14, 0.15],
        ],
        11,
        paintPlain(one),
        { start: 0, end: 0.012 },
    ),
    createBand(0.118, 0.034, [0.178, 0.166, 0.172], band, 11).translate(-0.025, 0, 0),
    paintShape(
        createLoft(
            [
                { at: [0.12, 0.102, 0], size: [0.012, 0.13] },
                { at: [0.225, 0.075, 0], size: [0.008, 0.095] },
            ],
            { up: [0, 1, 0], angles: SQUARE, start: 0, end: 0 },
        ),
        paintPlain(darken(one, 0.5)),
    ),
];

/** Pushed up onto the forehead, on a strap. */
export const createGoggles = (frame: THREE.Color, lens: THREE.Color) => [
    createBand(0.105, 0.032, [0.182, 0.17, 0.176], darken(frame, 0.6), 11).translate(-0.028, 0, 0),
    ...createGlasses(frame, lens, [0.178, 0.108]).slice(0, 5),
];
