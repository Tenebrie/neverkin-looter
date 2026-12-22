import * as THREE from 'three/webgpu';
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
