import * as THREE from 'three/webgpu';
import { createLoft, paintShape } from '../loftShapes.ts';
import type { Cover, Garment } from '../personShapes.ts';
import type { Dyes } from './garmentShapes.ts';
import {
    color,
    createBlock,
    createSkirtRows,
    createTube,
    darken,
    IRON,
    paintPlain,
    SQUARE,
    scatterStars,
} from './garmentShapes.ts';

const paint = new THREE.Color();

/** Open at the front, short there, and in long points at the back. */
export function createSplitSkirt({ main, trim }: Dyes): Garment {
    const [dark, lining] = [darken(main, 0.6), color(0x74434f)];
    return {
        slot: 'legs',
        cloth: [
            {
                ...{ from: 0.3, to: Math.PI * 2 - 0.3, columns: 17 },
                rows: createSkirtRows(0.6, 0.2),
                // Longest behind her, and in points.
                hem: (around) =>
                    -0.02 - 0.11 * Math.cos(around) - 0.045 * Math.cos(around * 5 + Math.PI),
                paint(column, row, isInside) {
                    if (isInside) return paint.copy(lining).multiplyScalar(0.7);
                    if (row === 5) return trim;
                    // Every other panel is a little darker, and all of them towards the hem.
                    const fold = column % 2 === 0 ? 1 : 0.86;
                    return paint
                        .copy(main)
                        .lerp(dark, row / 7)
                        .multiplyScalar(fold);
                },
            },
        ],
    };
}

/** Long and full, sewn from whatever there was. */
export function createPatchworkSkirt({ main, trim }: Dyes): Garment {
    const patches = [
        main,
        trim,
        color(0x5c6b45),
        color(0x7a3f38),
        color(0xa3936f),
        color(0x4d5a72),
    ];
    return {
        slot: 'legs',
        cloth: [
            {
                ...{ from: 0, to: Math.PI * 2, columns: 16 },
                rows: createSkirtRows(0.76, 0.19),
                hem: (around) => 0.025 * Math.sin(around + 1),
                paint(column, row, isInside) {
                    // Patches are two pieces wide, and shifted from one row to the next.
                    const patch = Math.floor((column + row * 3) / 2) + row * 5;
                    const one = patches[(patch * 7) % patches.length] ?? main;
                    const thread = row === 5 ? 0.6 : 1;
                    return paint.copy(one).multiplyScalar(isInside ? 0.45 : thread);
                },
            },
        ],
    };
}

/** Plain trousers, darker at the knees. */
export function createTrousers({ main, trim }: Dyes): Garment {
    const cloth: Cover = () => paint.copy(main);
    return {
        slot: 'legs',
        cover: {
            hips: (_corner, _normal, middle) => (middle.y < 0.17 ? paint.copy(main) : undefined),
            thigh: cloth,
            shin: (_corner, normal, middle) =>
                paint.copy(normal.x > 0.4 && middle.y > -0.1 ? trim : main),
        },
    };
}

/** Trousers with pads on the knees, and something strapped to the thigh. */
export function createPaddedTrousers(dyes: Dyes): Garment {
    const { main, trim } = dyes;
    return {
        ...createTrousers({ main, trim: main }),
        add: {
            shin: [
                createBlock([0.05, -0.005, 0], [0.035, 0.1, 0.085], trim),
                createBlock([0.0, 0.015, 0], [0.09, 0.016, 0.118], darken(trim, 0.6)),
            ],
            thigh: [
                createBlock([0.01, -0.2, 0], [0.155, 0.022, 0.15], darken(trim, 0.6)),
                createBlock([0.075, -0.2, 0], [0.02, 0.075, 0.045], IRON),
            ],
        },
    };
}

/** Of a uniform: straight down to the boots, with a stripe along the outside of each leg. */
export function createStripedTrousers({ main, trim }: Dyes): Garment {
    /** On top of the wool, by height and how far out it is. */
    const createStripe = (rows: readonly (readonly [y: number, z: number])[]) =>
        paintShape(
            createLoft(
                rows.map(([y, z]) => ({ at: [0.006, y, z], size: [0.018, 0.008] })),
                { up: [1, 0, 0], angles: SQUARE, start: 0, end: 0 },
            ),
            paintPlain(trim),
        );
    return {
        slot: 'legs',
        cover: {
            hips: (_corner, _normal, middle) => (middle.y < 0.17 ? paint.copy(main) : undefined),
            thigh: () => paint.copy(main),
            shin: () => paint.copy(main),
        },
        add: {
            thigh: [
                createTube(
                    [
                        [0.02, 0, 0.097, 0.105, 0.09],
                        [-0.17, 0.002, 0.087, 0.086, 0.081],
                        [-0.44, 0.003, 0.068, 0.066, 0.064],
                    ],
                    8,
                    paintPlain(main),
                    { start: 0.02, end: 0.03 },
                ),
                createStripe([
                    [0.01, 0.091],
                    [-0.17, 0.082],
                    [-0.44, 0.065],
                ]),
            ],
            shin: [
                createTube(
                    [
                        // As many sides as a leg has, and always inside of a boot.
                        [0.02, 0.002, 0.062, 0.062, 0.06],
                        [-0.12, -0.004, 0.053, 0.067, 0.057],
                        [-0.22, -0.002, 0.045, 0.057, 0.047],
                        [-0.33, 0, 0.039, 0.044, 0.039],
                        [-0.42, 0, 0.039, 0.042, 0.038],
                    ],
                    7,
                    paintPlain(main),
                    { start: 0.02, end: 0 },
                ),
                createStripe([
                    [0.02, 0.057],
                    [-0.12, 0.054],
                    [-0.22, 0.042],
                    [-0.33, 0.033],
                    [-0.42, 0.033],
                ]),
            ],
        },
    };
}

/** For riding: wide over the thighs, and tight from the knee down, with leather where they touch a saddle. */
export function createJodhpurs({ main, trim }: Dyes): Garment {
    const seam = darken(main, 0.72);
    /** Leather on the inside of the leg. */
    const paintPatched: Cover = (_corner, normal) =>
        paint.copy(normal.z < -0.5 ? trim : main).multiplyScalar(1 - 0.25 * Math.max(0, -normal.y));
    const paintAll = (corner: THREE.Vector3, normal: THREE.Vector3, middle: THREE.Vector3) =>
        paintPatched(corner, normal, middle) ?? main;
    return {
        slot: 'legs',
        cover: {
            hips: (_corner, _normal, middle) => (middle.y < 0.17 ? paint.copy(main) : undefined),
            thigh: () => paint.copy(main),
            shin: () => paint.copy(main),
        },
        add: {
            thigh: [
                paintShape(
                    createLoft(
                        [
                            { at: [0, 0.03, 0.004], size: [0.096, 0.09], below: 0.106 },
                            { at: [0, -0.07, 0.032], size: [0.112, 0.116], below: 0.126 },
                            { at: [0, -0.17, 0.04], size: [0.112, 0.122], below: 0.124 },
                            { at: [0, -0.28, 0.018], size: [0.089, 0.09], below: 0.091 },
                            { at: [0.003, -0.38, 0.002], size: [0.067, 0.063], below: 0.063 },
                            { at: [0.003, -0.44, 0], size: [0.062, 0.058], below: 0.058 },
                        ],
                        { up: [1, 0, 0], sides: 8, start: 0.02, end: 0.03 },
                    ),
                    paintAll,
                ),
            ],
            shin: [
                createTube(
                    [
                        [0.02, 0.002, 0.057, 0.057, 0.055],
                        [-0.1, -0.004, 0.051, 0.066, 0.055],
                        [-0.16, -0.006, 0.048, 0.066, 0.054],
                        [-0.24, -0.002, 0.044, 0.054, 0.047],
                        [-0.33, 0, 0.04, 0.044, 0.04],
                        [-0.42, 0, 0.04, 0.042, 0.038],
                    ],
                    7,
                    (corner, normal, middle) =>
                        middle.y > -0.14 ? paintAll(corner, normal, middle) : paint.copy(main),
                    { start: 0.02, end: 0 },
                ),
                createTube(
                    [
                        [-0.024, 0, 0.067, 0.073, 0.066],
                        [-0.052, 0, 0.065, 0.074, 0.066],
                    ],
                    7,
                    paintPlain(seam),
                ),
            ],
        },
    };
}

/** Rubber up to the chest, held up by braces, wide around the legs. */
export function createWaders({ main, trim }: Dyes): Garment {
    const rubber = paintPlain(main);
    return {
        slot: 'legs',
        cover: {
            hips: () => paint.copy(main),
            chest: (_corner, normal, middle) =>
                middle.y < 0.36 || (normal.x > 0.4 && middle.y < 0.43)
                    ? paint.copy(main)
                    : undefined,
            thigh: () => paint.copy(main),
            shin: () => paint.copy(main),
        },
        add: {
            chest: [0.075, -0.075].map((z) =>
                createBlock([0.128, 0.47, z], [0.022, 0.13, 0.024], trim, [0, 0, 0.42]),
            ),
            thigh: [
                createTube(
                    [
                        [0.0, 0, 0.1, 0.106, 0.09],
                        [-0.2, 0, 0.09, 0.088, 0.083],
                        [-0.43, 0, 0.076, 0.074, 0.072],
                    ],
                    7,
                    rubber,
                    { start: 0.02, end: 0.03 },
                ),
            ],
            shin: [
                createTube(
                    [
                        [0.01, 0, 0.072, 0.072, 0.07],
                        [-0.15, 0, 0.07, 0.08, 0.07],
                        [-0.38, 0, 0.066, 0.07, 0.064],
                    ],
                    7,
                    rubber,
                    { start: 0.02 },
                ),
                createBlock([0.066, 0.005, 0], [0.02, 0.08, 0.075], trim, [0.15, 0, 0]),
            ],
        },
    };
}

/** Silk, cut off at the knee, its edge frayed. */
export const createKneeSkirt = ({ main, trim }: Dyes): Garment => ({
    slot: 'legs',
    cloth: [
        {
            ...{ from: 0, to: Math.PI * 2, columns: 18 },
            rows: createSkirtRows(0.52, 0.17),
            // Cut with something that wasn't scissors.
            hem: (around) => 0.03 * Math.cos(around * 9) + 0.02 * Math.sin(around * 4),
            stiffness: 0.75,
            paint(column, row, isInside) {
                const fold = column % 2 === 0 ? 1.1 : 0.8;
                return paint.copy(row === 5 ? trim : main).multiplyScalar(isInside ? 0.45 : fold);
            },
        },
    ],
});

/** Long and plain, and hitched up at the right with twine. */
export const createHitchedSkirt = ({ main, trim }: Dyes): Garment => ({
    slot: 'legs',
    cloth: [
        {
            ...{ from: 0, to: Math.PI * 2, columns: 16 },
            rows: createSkirtRows(0.72, 0.15),
            hem: (around) => -0.24 * Math.max(0, Math.cos(around - 1.1)) ** 3,
            paint(column, row, isInside) {
                const fold = column % 3 === 0 ? 0.88 : 1;
                return paint.copy(row > 3 ? trim : main).multiplyScalar(isInside ? 0.5 : fold);
            },
        },
    ],
});

/** Where a star skirt is open: ahead of the right leg, in radians from straight ahead, and how far to either side. */
const SLIT = { at: 0.95, half: 0.2 };

/** Long and flowing, open at one side, a night sky whose stars gather above a gilded hem. */
export const createStarSkirt = ({ main, trim }: Dyes): Garment => ({
    slot: 'legs',
    cloth: [
        {
            ...{ from: SLIT.at + SLIT.half, to: SLIT.at - SLIT.half + Math.PI * 2, columns: 21 },
            rows: createSkirtRows(0.78, 0.21),
            // Its corners at the slit are cut round, and it is a little longer behind.
            hem: (around) =>
                -0.16 * Math.max(0, Math.cos(around - SLIT.at)) ** 6 - 0.03 * Math.cos(around),
            stiffness: 0.8,
            paint(column, row, isInside) {
                const fold = column % 2 === 0 ? 1.12 : 0.8;
                return paint.copy(row === 5 ? trim : main).multiplyScalar(isInside ? 0.5 : fold);
            },
            stars: scatterStars(20, 5),
        },
    ],
});
