import * as THREE from 'three/webgpu';
import { createLoft, paintShape } from '../loftShapes.ts';
import type { Garment } from '../personShapes.ts';
import type { Dyes } from './garmentShapes.ts';
import {
    color,
    COPPER,
    createBand,
    createBlock,
    createTube,
    darken,
    SQUARE,
} from './garmentShapes.ts';

const paint = new THREE.Color();

/** A foot from the heel to the toes, in the space of the shin. */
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
            createFoot(main, trim, 1.04),
            createSole(darken(main, 0.55), -0.07, 0.19, 0.016),
        ],
    },
});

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
            createFoot(main, trim, 1.12),
            createSole(trim, -0.09, 0.2, 0.036, 0.066),
            createBand(-0.345, 0.012, [0.054, 0.06, 0.054], COPPER, 7),
            createBand(-0.4, 0.012, [0.058, 0.061, 0.056], COPPER, 7),
        ],
    },
    shine: {
        shin: [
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
