import * as THREE from 'three/webgpu';
import { createBlade, createUpright, paintShape } from '../loftShapes.ts';
import type { Cover, Garment } from '../personShapes.ts';
import type { Dyes } from './garmentShapes.ts';
import {
    BRASS,
    color,
    createBand,
    createBlock,
    createTube,
    darken,
    IRON,
} from './garmentShapes.ts';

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

/** Thick rubber, clamped onto the sleeves of a diving suit with a wide ring and its bolts. */
export function createDivingGloves({ main, trim }: Dyes): Garment {
    const bolts = Array.from({ length: 6 }, (_, index) => {
        const around = ((index + 0.5) / 6) * Math.PI * 2;
        return createBlock(
            [Math.cos(around) * 0.079, 0.055, Math.sin(around) * 0.075],
            [0.016, 0.018, 0.018],
            BRASS,
            [0, -around, 0],
        );
    });
    return {
        slot: 'hands',
        cover: { lowerArm: coverHand(main) },
        add: {
            lowerArm: [
                createThickHand(main, main, 1.3),
                createTube(
                    [
                        [0.03, 0, 0.074, 0.074, 0.07],
                        [0.04, 0, 0.08, 0.08, 0.076],
                        [0.07, 0, 0.08, 0.08, 0.076],
                        [0.08, 0, 0.066, 0.066, 0.062],
                        [WRIST + 0.01, 0, 0.05, 0.05, 0.046],
                    ],
                    9,
                    (_corner, normal, middle) =>
                        paint
                            .copy(middle.y < 0.082 ? trim : main)
                            .multiplyScalar(0.9 + 0.2 * normal.y),
                    { start: 0 },
                ),
                ...bolts,
            ],
        },
    };
}

/** Rolled-up sleeves, kept out of the drinks by a garter with a clasp. */
export const createSleeveGarters = ({ main, trim }: Dyes): Garment => ({
    slot: 'hands',
    add: {
        upperArm: [
            createBand(0.0, 0.032, [0.068, 0.068, 0.067], main, 7),
            createBand(0.0, 0.012, [0.071, 0.071, 0.07], trim, 7),
        ],
        lowerArm: [createBand(-0.07, 0.05, [0.062, 0.062, 0.061], color(0xbfb6a6), 7)],
    },
});

/** Bare fingers, a padded palm and a strap around the wrist. */
export const createFingerlessGloves = ({ main, trim }: Dyes): Garment => ({
    slot: 'hands',
    cover: {
        lowerArm: (_corner, _normal, middle) =>
            middle.y > WRIST && middle.y < 0.2 ? paint.copy(main) : undefined,
    },
    add: {
        lowerArm: [
            createTube(
                [
                    [WRIST - 0.02, 0, 0.038, 0.038, 0.034],
                    [WRIST + 0.035, 0, 0.044, 0.041, 0.029],
                    [WRIST + 0.06, 0, 0.042, 0.038, 0.026],
                ],
                6,
                (_corner, normal) => paint.copy(main).multiplyScalar(0.95 + 0.15 * normal.y),
            ),
            createBand(WRIST - 0.01, 0.03, [0.043, 0.043, 0.039], trim, 7),
        ],
    },
});

/** Silk, past the elbow. */
export const createOperaGloves = ({ main, trim }: Dyes): Garment => ({
    slot: 'hands',
    cover: {
        lowerArm: () => paint.copy(main),
        upperArm: (_corner, _normal, middle) => (middle.y > 0.05 ? paint.copy(main) : undefined),
    },
    add: { upperArm: [createBand(0.045, 0.018, [0.051, 0.048, 0.049], trim, 7)] },
});

/** Twice as large as the hand inside: leather with stiff cuffs up to the elbow, and fingertips that still glow. */
export function createWeldingGauntlets({ main, trim }: Dyes): Garment {
    const strap = darken(main, 0.5);
    return {
        slot: 'hands',
        cover: { lowerArm: (_corner, _normal, middle) => (middle.y > -0.1 ? main : undefined) },
        add: {
            lowerArm: [
                createThickHand(main, trim, 2.1),
                // The thumb.
                createBlock([0.035, 0.18, 0.066], [0.06, 0.085, 0.042], main, [0.45, 0, 0]),
                createTube(
                    [
                        [-0.15, 0, 0.158, 0.158, 0.15],
                        [-0.13, 0, 0.161, 0.161, 0.153],
                        [0.02, 0, 0.113, 0.113, 0.108],
                        [WRIST, 0, 0.084, 0.084, 0.076],
                    ],
                    7,
                    (_corner, normal, middle) =>
                        paint
                            .copy(middle.y < -0.05 ? trim : main)
                            .multiplyScalar(1 - 0.25 * normal.y),
                    { start: -0.05, end: 0 },
                ),
                createBand(-0.02, 0.038, [0.133, 0.133, 0.127], strap, 7),
                createBlock([0.131, -0.02, 0], [0.02, 0.058, 0.058], BRASS),
                createBand(0.105, 0.022, [0.093, 0.093, 0.085], strap, 7),
            ],
        },
        shine: {
            lowerArm: [
                [0.064, 0.212, 0.022],
                [0.06, 0.225, -0.02],
                [-0.055, 0.215, 0.014],
            ].map(([x = 0, y = 0, z = 0]) =>
                createBlock([x, y, z], [0.022, 0.026, 0.012], color(0xff8a2a), [0.4, 0, 0.3]),
            ),
        },
    };
}
