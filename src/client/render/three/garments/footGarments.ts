import * as THREE from 'three/webgpu';
import { createBlade, createLoft, paintShape } from '../loftShapes.ts';
import type { Garment } from '../personShapes.ts';
import type { Dyes } from './garmentShapes.ts';
import { createHoofCap } from './hoofGarments.ts';
import {
    BRASS,
    color,
    COPPER,
    createBand,
    createBlock,
    createTube,
    darken,
    IRON,
    SQUARE,
} from './garmentShapes.ts';

const paint = new THREE.Color();

/** A foot from the heel to the toes. It turns around the ankle, but is measured as the shin is. */
const createFoot = (one: THREE.Color, toe: THREE.Color, wide = 1) =>
    paintShape(
        createLoft(
            [
                { at: [-0.055, -0.44, 0], size: [0.03, 0.045 * wide] },
                { at: [0.04, -0.43, 0], size: [0.045, 0.054 * wide] },
                { at: [0.12, -0.452, 0], size: [0.03, 0.06 * wide] },
                { at: [0.175, -0.462, 0], size: [0.018, 0.045 * wide] },
            ],
            { up: [0, 1, 0], sides: 6, start: 0.01, end: 0.012 },
        ),
        (_corner, normal, middle) =>
            paint.copy(middle.x > 0.12 ? toe : one).multiplyScalar(0.95 + 0.25 * normal.y),
    );

const createSole = (one: THREE.Color, from: number, to: number, tall: number, wide = 0.058) =>
    paintShape(
        createLoft(
            [
                { at: [from, -0.5 + tall / 2, 0], size: [tall / 1.4, wide * 1.2] },
                { at: [to, -0.5 + tall / 2, 0], size: [tall / 1.4, wide * 1.05] },
            ],
            { up: [0, 1, 0], angles: SQUARE, start: 0, end: 0 },
        ),
        () => paint.copy(one),
    );

/** Sturdy and laced, up to the middle of the shin, with a cuff and a heel. */
export const createLacedBoots = ({ main, trim }: Dyes): Garment => ({
    slot: 'feet',
    add: {
        shin: [
            createTube(
                [
                    [-0.225, 0, 0.055, 0.064, 0.056],
                    [-0.36, 0.002, 0.05, 0.054, 0.05],
                    [-0.43, 0.005, 0.056, 0.058, 0.052],
                    [-0.47, 0.005, 0.055, 0.058, 0.05],
                ],
                7,
                (_corner, normal) => paint.copy(main).multiplyScalar(1 + 0.25 * normal.y),
            ),
            createBand(-0.195, 0.05, [0.066, 0.079, 0.067], trim, 7),
        ],
        foot: [
            createFoot(main, main),
            createSole(darken(main, 0.5), 0.05, 0.19, 0.022),
            createSole(darken(main, 0.5), -0.08, 0, 0.034),
        ],
    },
});

/** Soft suede, folded over at the top, with patches on the toes. */
export const createSoftBoots = ({ main, trim }: Dyes): Garment => ({
    slot: 'feet',
    add: {
        shin: [
            createTube(
                [
                    [-0.14, 0, 0.062, 0.076, 0.064],
                    [-0.27, 0, 0.056, 0.064, 0.056],
                    [-0.33, 0, 0.061, 0.066, 0.059],
                    [-0.39, 0.002, 0.054, 0.056, 0.052],
                    [-0.47, 0.005, 0.056, 0.058, 0.052],
                ],
                7,
                (_corner, normal) => paint.copy(main).multiplyScalar(1 + 0.25 * normal.y),
            ),
            createBand(-0.13, 0.07, [0.07, 0.083, 0.071], darken(main, 1.25), 7),
        ],
        foot: [createFoot(main, trim, 1.04), createSole(darken(main, 0.55), -0.07, 0.19, 0.016)],
        hoof: [
            createTube(
                [
                    [-0.2, 0, 0.046, 0.046, 0.043],
                    [-0.29, 0, 0.051, 0.051, 0.048],
                    [-0.39, 0.008, 0.047, 0.045, 0.045],
                ],
                7,
                (_corner, normal) => paint.copy(main).multiplyScalar(1 + 0.25 * normal.y),
            ),
            createBand(-0.2, 0.06, [0.053, 0.053, 0.05], darken(main, 1.25), 7),
            ...createHoofCap(main, darken(main, 0.55)),
            createBlock([0.085, -0.475, 0.03], [0.02, 0.03, 0.035], trim),
        ],
    },
});

/** The upper of a shoe that ends below the ankle. */
const createCollarOfShoe = (one: THREE.Color, top = -0.4) =>
    createTube(
        [
            [top, 0, 0.049, 0.053, 0.047],
            [-0.46, 0.005, 0.056, 0.06, 0.052],
        ],
        7,
        (_corner, normal) => paint.copy(one).multiplyScalar(1 + 0.2 * normal.y),
    );

/** Black and polished, on rubber that doesn't slip. */
export const createShoes = ({ main, trim }: Dyes): Garment => ({
    slot: 'feet',
    add: {
        foot: [
            createCollarOfShoe(main),
            createFoot(main, darken(main, 1.5)),
            createSole(trim, -0.08, 0.19, 0.022),
        ],
    },
});

/** Light, with a thick sole and a bright stripe. */
export const createRunners = ({ main, trim }: Dyes): Garment => ({
    slot: 'feet',
    add: {
        foot: [
            createCollarOfShoe(main, -0.385),
            createFoot(main, darken(main, 0.7), 1.06),
            createSole(trim, -0.09, 0.2, 0.034, 0.062),
            createBlock([0.03, -0.43, 0], [0.03, 0.05, 0.112], trim, [0, 0, 0.5]),
        ],
    },
});

/** Rubber up to the knee, with a toe of steel. */
export const createRubberBoots = ({ main, trim }: Dyes): Garment => ({
    slot: 'feet',
    add: {
        shin: [
            createTube(
                [
                    [-0.1, 0, 0.074, 0.086, 0.076],
                    [-0.3, 0, 0.064, 0.07, 0.063],
                    [-0.47, 0.005, 0.062, 0.066, 0.058],
                ],
                7,
                (_corner, normal) => paint.copy(main).multiplyScalar(1 + 0.25 * normal.y),
            ),
            createBand(-0.105, 0.025, [0.079, 0.091, 0.081], darken(main, 0.65), 7),
        ],
        foot: [
            createFoot(main, trim, 1.18),
            createSole(darken(main, 0.4), -0.09, 0.2, 0.034, 0.066),
        ],
    },
});

/** Satin, with a strap, and heels that were sawn down. */
export const createHeels = ({ main, trim }: Dyes): Garment => ({
    slot: 'feet',
    add: {
        shin: [createBand(-0.4, 0.016, [0.043, 0.046, 0.041], trim, 7)],
        foot: [
            createFoot(main, main, 0.88),
            createSole(trim, 0.05, 0.18, 0.012, 0.045),
            createBlock([-0.045, -0.475, 0], [0.034, 0.05, 0.04], trim),
        ],
    },
});

/** Carved from wood and round, with a flower painted on the toe. */
export const createClogs = ({ main, trim }: Dyes): Garment => ({
    slot: 'feet',
    add: {
        foot: [
            createFoot(main, main, 1.25),
            createSole(darken(main, 0.7), -0.08, 0.19, 0.036, 0.062),
            createBlock([0.1, -0.415, 0], [0.036, 0.012, 0.036], trim, [0, 0.8, -0.3]),
            createBlock([0.1, -0.412, 0], [0.016, 0.014, 0.016], color(0xc9a24a), [0, 0, -0.3]),
        ],
    },
});

/** Laced boots with steel spikes strapped to the insides, for poles. */
export function createClimbingBoots(dyes: Dyes): Garment {
    const boots = createLacedBoots(dyes);
    return {
        ...boots,
        add: {
            ...boots.add,
            shin: [
                ...(boots.add?.shin ?? []),
                createBand(-0.33, 0.022, [0.057, 0.062, 0.057], IRON, 7),
                createBand(-0.42, 0.022, [0.062, 0.064, 0.058], IRON, 7),
                // On both sides of each boot.
                ...[1, -1].map((side) =>
                    paintShape(
                        createBlade(
                            [0.0, -0.41, side * 0.055],
                            [0.03, -0.475, side * 0.105],
                            0.018,
                            [1, 0, 0],
                        ),
                        () => paint.copy(IRON).multiplyScalar(1.5),
                    ),
                ),
            ],
        },
    };
}

/** High-tops on thick rubber, wired with copper that sparks. */
export const createSneakers = ({ main, trim }: Dyes): Garment => ({
    slot: 'feet',
    add: {
        shin: [
            createTube(
                [
                    [-0.33, 0, 0.05, 0.056, 0.05],
                    [-0.41, 0.004, 0.055, 0.057, 0.053],
                    [-0.46, 0.005, 0.057, 0.06, 0.053],
                ],
                7,
                (_corner, normal) => paint.copy(main).multiplyScalar(1 + 0.2 * normal.y),
            ),
            createBand(-0.345, 0.012, [0.054, 0.06, 0.054], COPPER, 7),
            createBand(-0.4, 0.012, [0.058, 0.061, 0.056], COPPER, 7),
        ],
        foot: [createFoot(main, trim, 1.12), createSole(trim, -0.09, 0.2, 0.036, 0.066)],
        hoof: [
            ...createHoofCap(main, trim),
            createBand(-0.33, 0.1, [0.046, 0.046, 0.043], main, 7),
            createBand(-0.35, 0.012, [0.05, 0.05, 0.047], COPPER, 7),
            createBand(-0.4, 0.012, [0.056, 0.054, 0.054], COPPER, 7).translate(0.012, 0, 0),
        ],
    },
    shine: {
        hoof: [
            createBlock([0.07, -0.39, 0.02], [0.01, 0.055, 0.008], color(0xc4e8ff), [0.5, 0, 0.3]),
            createBlock([0.02, -0.43, 0.06], [0.05, 0.01, 0.008], color(0xc4e8ff), [0, 0, 0.6]),
        ],
        foot: [
            createBlock(
                [0.06, -0.385, 0.012],
                [0.01, 0.055, 0.008],
                color(0xc4e8ff),
                [0.5, 0, 0.5],
            ),
            createBlock([0.0, -0.42, 0.06], [0.05, 0.01, 0.008], color(0xc4e8ff), [0, 0, 0.6]),
        ],
    },
});

/** Of a diver, to stay down: thick leather with straps, a cap of copper, and a slab of lead under it all. */
export function createLeadBoots({ main, trim }: Dyes): Garment {
    const [lead, strap] = [color(0x6d7278), darken(main, 0.6)];
    return {
        slot: 'feet',
        add: {
            shin: [
                createTube(
                    [
                        [-0.17, 0, 0.081, 0.093, 0.082],
                        [-0.3, 0, 0.076, 0.085, 0.076],
                        [-0.38, 0.002, 0.074, 0.08, 0.073],
                        [-0.435, 0.005, 0.074, 0.078, 0.07],
                    ],
                    8,
                    (_corner, normal) => paint.copy(main).multiplyScalar(1 + 0.25 * normal.y),
                ),
                createBand(-0.175, 0.045, [0.089, 0.101, 0.09], darken(main, 1.35), 8),
                ...[-0.26, -0.35].flatMap((y) => [
                    createBand(y, 0.026, [0.085, 0.095, 0.085], strap, 8),
                    createBlock([0.034, y, 0.078], [0.036, 0.04, 0.016], BRASS, [0, 0.4, 0]),
                ]),
            ],
            foot: [
                paintShape(
                    createLoft(
                        [
                            { at: [-0.075, -0.43, 0], size: [0.04, 0.062] },
                            { at: [0.03, -0.415, 0], size: [0.052, 0.072] },
                            { at: [0.12, -0.43, 0], size: [0.04, 0.074] },
                            { at: [0.18, -0.44, 0], size: [0.026, 0.06] },
                        ],
                        { sides: 8, start: 0.01, end: 0.012 },
                    ),
                    (_corner, normal) => paint.copy(main).multiplyScalar(0.95 + 0.25 * normal.y),
                ),
                paintShape(
                    createLoft(
                        [
                            { at: [0.115, -0.432, 0], size: [0.05, 0.08] },
                            { at: [0.17, -0.438, 0], size: [0.038, 0.072] },
                            { at: [0.205, -0.446, 0], size: [0.022, 0.05] },
                        ],
                        { sides: 8, start: 0, end: 0.008 },
                    ),
                    (_corner, normal) => paint.copy(trim).multiplyScalar(0.9 + 0.25 * normal.y),
                ),
                createSole(lead, -0.105, 0.215, 0.056, 0.086),
                createSole(darken(lead, 0.7), -0.1, 0.21, 0.012, 0.09),
            ],
        },
    };
}

/** Up to the knee, with a wide cuff in points, and laces crossed all the way up. */
export function createLacedKneeBoots({ main, trim }: Dyes): Garment {
    const cuff = darken(main, 1.35);
    const laces = [-0.16, -0.225, -0.29, -0.355].flatMap((y) =>
        [-1, 1].map((side) =>
            createBlock([0.066 - (y + 0.16) * -0.03, y, 0], [0.012, 0.012, 0.085], trim, [
                side * 0.62,
                0,
                0,
            ]),
        ),
    );
    return {
        slot: 'feet',
        add: {
            shin: [
                createTube(
                    [
                        [-0.09, 0, 0.066, 0.08, 0.067],
                        [-0.2, 0, 0.061, 0.072, 0.06],
                        [-0.34, 0.002, 0.052, 0.056, 0.05],
                        [-0.43, 0.005, 0.057, 0.058, 0.052],
                        [-0.47, 0.005, 0.056, 0.058, 0.05],
                    ],
                    7,
                    (_corner, normal) => paint.copy(main).multiplyScalar(1 + 0.25 * normal.y),
                ),
                createTube(
                    [
                        [-0.15, 0, 0.083, 0.095, 0.084],
                        [-0.045, 0, 0.076, 0.088, 0.077],
                    ],
                    7,
                    (_corner, normal) => paint.copy(cuff).multiplyScalar(1 + 0.25 * normal.y),
                    { start: 0, end: 0 },
                ),
                createBand(-0.38, 0.02, [0.061, 0.063, 0.057], trim, 7),
                ...laces,
            ],
            foot: [
                createFoot(main, darken(main, 0.8), 0.94),
                createSole(darken(main, 0.45), 0.05, 0.19, 0.016, 0.052),
                createSole(darken(main, 0.45), -0.08, -0.01, 0.044, 0.048),
            ],
        },
    };
}
