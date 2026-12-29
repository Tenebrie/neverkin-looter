import * as THREE from 'three/webgpu';
import { createBlade, mergeShapes, paintShape } from '../loftShapes.ts';
import type { Garment } from '../personShapes.ts';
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

// In the space of a shin that ends in a hoof, which stands on the ground 0.51 below the knee or hock.

/** Around the cannon, right above the hoof. */
const ANKLE = [0.043, 0.043, 0.04] as const;

/** A cap over a cloven hoof, with a dent between its toes. */
export const createHoofCap = (one: THREE.Color, sole: THREE.Color) => [
    createTube(
        [
            [-0.375, 0.008, 0.047, 0.045, 0.045],
            [-0.42, 0.018, 0.056, 0.05, 0.055],
            [-0.495, 0.028, 0.07, 0.052, 0.065],
        ],
        8,
        (_corner, normal) => one.clone().multiplyScalar(0.95 + 0.25 * normal.y),
    ),
    createTube(
        [
            [-0.495, 0.028, 0.074, 0.056, 0.069],
            [-0.515, 0.03, 0.074, 0.056, 0.069],
        ],
        8,
        () => sole,
    ),
    createBlock([0.085, -0.45, 0], [0.03, 0.08, 0.01], darken(one, 0.45), [0, 0, 0.12]),
];

/** Felt, with a buckled strap around the top. */
export const createHoofCovers = ({ main, trim }: Dyes): Garment => ({
    slot: 'hooves',
    add: {
        hoof: [
            ...createHoofCap(main, darken(main, 0.6)),
            createBand(-0.385, 0.026, [0.053, 0.05, 0.05], trim, 8).translate(0.01, 0, 0),
            createBlock([0.064, -0.385, 0], [0.012, 0.034, 0.034], BRASS),
        ],
    },
});

/** Wound up the leg, every other turn of it bright. */
export const createHoofWraps = ({ main, trim }: Dyes): Garment => ({
    slot: 'hooves',
    add: {
        hoof: [
            ...createHoofCap(main, darken(main, 0.6)),
            ...[-0.22, -0.26, -0.3, -0.34, -0.38].map((y, index) =>
                createBand(y, 0.042, ANKLE, index % 2 ? trim : main, 7).rotateZ(
                    index % 2 ? 0.02 : -0.02,
                ),
            ),
        ],
    },
});

/** Wide plates of steel under sleeves of rubber, so that one doesn't sink. */
export const createHoofGuards = ({ main, trim }: Dyes): Garment => ({
    slot: 'hooves',
    add: {
        hoof: [
            createTube(
                [
                    [-0.27, 0, 0.056, 0.056, 0.053],
                    [-0.4, 0.01, 0.06, 0.058, 0.058],
                    [-0.49, 0.026, 0.082, 0.068, 0.078],
                ],
                8,
                (_corner, normal) => main.clone().multiplyScalar(1 + 0.2 * normal.y),
            ),
            createTube(
                [
                    [-0.515, 0.03, 0.14, 0.125, 0.125],
                    [-0.49, 0.03, 0.13, 0.115, 0.115],
                ],
                10,
                (_corner, normal) => trim.clone().multiplyScalar(0.9 + 0.2 * normal.y),
                { start: 0, end: 0.004 },
            ),
        ],
    },
});

/** Velvet around the ankle, tied in a bow, with beads of light. */
export const createHoofRibbons = ({ main, trim }: Dyes): Garment => {
    const wing = (side: number, length: number, drop: number) =>
        paintShape(
            createBlade([0.045, -0.31, 0], [0.075, -0.31 + drop, side * length], 0.045, [1, 0, 0]),
            (_corner, normal) => main.clone().multiplyScalar(1 + 0.2 * normal.y),
        );
    return {
        slot: 'hooves',
        add: {
            hoof: [
                createBand(-0.31, 0.05, [0.044, 0.044, 0.041], main, 7),
                ...[1, -1].flatMap((side) => [wing(side, 0.11, 0.045), wing(side, 0.06, -0.11)]),
                createBlock([0.052, -0.31, 0], [0.026, 0.034, 0.034], trim),
            ],
        },
        shine: {
            hoof: [0.9, 1.9, 3.14, -1.9, -0.9].map((around) =>
                createBlock(
                    [Math.cos(around) * 0.045, -0.31, Math.sin(around) * 0.043],
                    [0.01, 0.01, 0.01],
                    color(0xc79aff),
                ),
            ),
        },
    };
};

/** Knitted, up to the middle of the leg, with a sole of leather. */
export const createHoofSocks = ({ main, trim }: Dyes): Garment => ({
    slot: 'hooves',
    add: {
        hoof: [
            createTube(
                [
                    [-0.17, 0, 0.044, 0.046, 0.042],
                    [-0.24, 0, 0.041, 0.041, 0.038],
                    [-0.31, 0, 0.046, 0.046, 0.043],
                    [-0.39, 0.008, 0.047, 0.045, 0.045],
                ],
                7,
                (_corner, _normal, middle) =>
                    (Math.floor(middle.y / 0.035) & 1 ? main : darken(main, 0.86)).clone(),
            ),
            createBand(-0.17, 0.035, [0.052, 0.054, 0.05], trim, 7),
            ...createHoofCap(main, darken(trim, 0.6)),
        ],
    },
});

/** On plates of steel, with spikes around the edge, for climbing poles. */
export const createHoofSpikes = ({ main, trim }: Dyes): Garment => ({
    slot: 'hooves',
    add: {
        hoof: [
            ...createHoofCap(main, IRON),
            createBand(-0.39, 0.03, [0.054, 0.051, 0.051], trim, 8).translate(0.01, 0, 0),
            mergeShapes(
                [-1.5, -0.75, 0, 0.75, 1.5].map((around) => {
                    const [x, z] = [Math.cos(around), Math.sin(around)];
                    return paintShape(
                        createBlade(
                            [0.03 + x * 0.06, -0.495, z * 0.06],
                            [0.03 + x * 0.12, -0.512, z * 0.115],
                            0.018,
                            [0, 1, 0],
                        ),
                        () => IRON.clone().multiplyScalar(1.6),
                    );
                }),
            ),
        ],
    },
});

/** Straps such as a falcon has around its legs, wound up over a cap of leather, with a bell. */
export const createHoofJesses = ({ main, trim }: Dyes): Garment => ({
    slot: 'hooves',
    add: {
        hoof: [
            ...createHoofCap(main, darken(main, 0.5)),
            createTube(
                [
                    [-0.17, 0, 0.05, 0.05, 0.047],
                    [-0.38, 0.004, 0.046, 0.046, 0.043],
                ],
                7,
                (_corner, normal) => main.clone().multiplyScalar(1 + 0.2 * normal.y),
            ),
            ...[-0.2, -0.26, -0.32].flatMap((y) =>
                [-0.35, 0.35].map((lean) =>
                    createBand(y, 0.016, [0.054, 0.054, 0.051], trim, 7).applyMatrix4(
                        new THREE.Matrix4()
                            .makeTranslation(0, y, 0)
                            .multiply(new THREE.Matrix4().makeRotationZ(lean))
                            .multiply(new THREE.Matrix4().makeTranslation(0, -y, 0)),
                    ),
                ),
            ),
            createTube(
                [
                    [-0.42, 0, 0.03, 0.03, 0.03],
                    [-0.4, 0, 0.024, 0.024, 0.024],
                    [-0.375, 0, 0.018, 0.018, 0.018],
                ],
                7,
                (_corner, normal) => BRASS.clone().multiplyScalar(1.2 + 0.2 * normal.y),
                { start: 0, end: 0.01 },
            ).translate(0.02, 0, 0.075),
        ],
    },
});
