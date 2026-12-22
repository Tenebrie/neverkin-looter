import * as THREE from 'three/webgpu';
import { createBlade, createUpright, paintShape } from '../loftShapes.ts';
import type { Cover, Garment } from '../personShapes.ts';
import type { Dyes } from './garmentShapes.ts';
import { color, createBand, createTube, darken, IRON } from './garmentShapes.ts';

const paint = new THREE.Color();
/** Where the wrist is on a lower arm, whose hand reaches on to 0.25. */
const WRIST = 0.125;

const coverHand =
    (one: THREE.Color): Cover =>
    (_corner, _normal, middle) =>
        middle.y > WRIST ? paint.copy(one) : undefined;

/** A hand in something thick, from the wrist to the fingertips, which may have a colour of their own. */
const createThickHand = (one: THREE.Color, tips: THREE.Color, thick: number) =>
    paintShape(
        createUpright(
            [
                [WRIST, 0, 0.036, 0.036, 0.032],
                [WRIST + 0.035, 0, 0.044 * thick, 0.041 * thick, 0.03 * thick],
                [WRIST + 0.075, 0, 0.041 * thick, 0.037 * thick, 0.026 * thick],
            ],
            6,
            { start: 0, end: 0.035 },
        ),
        (_corner, normal, middle) =>
            paint.copy(middle.y > WRIST + 0.08 ? tips : one).multiplyScalar(0.95 + 0.15 * normal.y),
    );

/** Short canvas gloves with leather at the fingertips. */
export const createWorkGloves = ({ main, trim }: Dyes): Garment => ({
    slot: 'hands',
    cover: { lowerArm: coverHand(main) },
    add: {
        lowerArm: [
            createThickHand(main, trim, 1),
            createBand(WRIST, 0.045, [0.042, 0.042, 0.038], darken(main, 0.8), 7),
        ],
    },
});

/** Split leather up to the elbow, black at the fingertips. */
export const createLongGloves = ({ main, trim }: Dyes): Garment => ({
    slot: 'hands',
    cover: {
        lowerArm: (_corner, _normal, middle) => (middle.y > -0.1 ? paint.copy(main) : undefined),
    },
    add: {
        lowerArm: [
            createThickHand(main, trim, 1.12),
            createTube(
                [
                    [-0.1, 0, 0.072, 0.072, 0.07],
                    [0.03, 0, 0.056, 0.056, 0.054],
                    [WRIST, 0, 0.042, 0.042, 0.038],
                ],
                7,
                (corner, normal) =>
                    paint
                        .copy(main)
                        .multiplyScalar((corner.y < -0.08 ? 0.8 : 1) * (1 - 0.15 * normal.y)),
            ),
        ],
    },
});

/** Knitted, round, and with a cuff of fleece. */
export const createMittens = ({ main, trim }: Dyes): Garment => ({
    slot: 'hands',
    cover: { lowerArm: coverHand(main) },
    add: {
        lowerArm: [
            createThickHand(main, darken(trim, 1.1), 1.3),
            createTube(
                [
                    [WRIST - 0.045, 0, 0.044, 0.044, 0.042],
                    [WRIST - 0.02, 0, 0.06, 0.06, 0.058],
                    [WRIST + 0.012, 0, 0.056, 0.056, 0.052],
                ],
                7,
                (_corner, normal) => paint.copy(trim).multiplyScalar(0.9 + 0.12 * normal.y),
            ),
        ],
    },
});

/** Dark leather with shards of a windscreen over the knuckles, cold inside. */
export function createGauntlets({ main, trim }: Dyes): Garment {
    const shards = [
        [0.03, 0.12, 0.018, 0.1],
        [0.036, 0.15, -0.004, 0.115],
        [0.03, 0.185, -0.022, 0.09],
    ] as const;
    return {
        slot: 'hands',
        cover: { lowerArm: coverHand(main) },
        add: {
            lowerArm: [
                createThickHand(main, main, 1.25),
                createTube(
                    [
                        [-0.02, 0, 0.066, 0.066, 0.063],
                        [0.05, 0, 0.06, 0.06, 0.056],
                        [WRIST, 0, 0.046, 0.046, 0.042],
                    ],
                    6,
                    (_corner, normal) => paint.copy(main).multiplyScalar(1 - 0.2 * normal.y),
                ),
                createBand(0.0, 0.02, [0.069, 0.069, 0.066], IRON, 6),
                ...shards.map(([x, y, z, long]) =>
                    paintShape(
                        createBlade([x, y, z], [x + long * 0.8, y - 0.01, z], 0.026, [0, 0, 1]),
                        (_corner, normal) => paint.copy(trim).multiplyScalar(0.9 + 0.3 * normal.y),
                    ),
                ),
            ],
        },
        shine: { lowerArm: [createBand(0.075, 0.008, [0.061, 0.061, 0.057], color(0x9fdcf0), 6)] },
    };
}
