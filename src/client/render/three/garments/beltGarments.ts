import * as THREE from 'three/webgpu';
import { createLoft, mergeShapes, paintShape, placeShape } from '../loftShapes.ts';
import type { Garment } from '../personShapes.ts';
import type { Dyes } from './garmentShapes.ts';
import {
    BRASS,
    color,
    createBand,
    createBlock,
    createSkirtRows,
    createTube,
    darken,
    IRON,
    LEATHER,
    paintPlain,
    SQUARE,
} from './garmentShapes.ts';

/** Around the waist, over whatever else is worn there. */
const WAIST = [0.146, 0.142, 0.176] as const;
/** On her right hip, turned outwards. */
const atHip = (shapes: THREE.BufferGeometry[]) =>
    placeShape(mergeShapes(shapes), [0.035, 0.07, 0.215], [-0.14, 0, 0.08]);

/** Leather with a buckle, and a holster for a deck of cards. */
export const createDeckBelt = ({ main, trim }: Dyes): Garment => ({
    slot: 'waist',
    add: {
        hips: [
            createBand(0.157, 0.05, WAIST, main),
            createBlock([0.15, 0.157, 0], [0.022, 0.062, 0.066], BRASS),
            atHip([
                createBlock([0, -0.01, 0], [0.095, 0.15, 0.05], main),
                createBlock([0, 0.05, 0], [0.105, 0.05, 0.06], trim),
            ]),
        ],
    },
});

/** Thick rope, twice around, with a knot whose ends hang down, and an iron ring. */
export function createRopeBelt({ main }: Dyes): Garment {
    const end = (z: number, long: number, lean: number) =>
        createTube(
            [
                [0, 0, 0.014, 0.014, 0.014],
                [-long * 0.8, 0, 0.013, 0.013, 0.013],
                [-long, 0, 0.022, 0.022, 0.022],
            ],
            5,
            paintPlain(main),
        )
            .rotateX(lean)
            .translate(0.165, 0.15, z);
    const ring = paintShape(
        new THREE.TorusGeometry(0.036, 0.008, 4, 9).toNonIndexed(),
        paintPlain(IRON),
    );
    ring.deleteAttribute('uv');
    return {
        slot: 'waist',
        add: {
            hips: [
                createBand(0.175, 0.026, WAIST, main),
                createBand(0.143, 0.026, [0.151, 0.147, 0.182], darken(main, 0.82)),
                createBlock([0.16, 0.157, 0], [0.045, 0.06, 0.055], main, [0.6, 0, 0]),
                end(0.015, 0.2, 0.12),
                end(-0.015, 0.15, -0.16),
                ring.translate(0.05, 0.105, 0.185),
            ],
        },
    };
}

/** Webbing with a box at the buckle, whose round eye glows. */
export const createEmitterBelt = ({ main, trim }: Dyes): Garment => ({
    slot: 'waist',
    add: {
        hips: [
            createBand(0.157, 0.062, WAIST, main),
            createBlock([0.168, 0.157, 0], [0.055, 0.095, 0.125], trim),
            createBlock([0.05, 0.157, 0.18], [0.075, 0.05, 0.03], trim),
            createBlock([0.05, 0.157, -0.18], [0.075, 0.05, 0.03], trim),
        ],
    },
    shine: {
        hips: [
            paintShape(
                createLoft(
                    [
                        { at: [0.19, 0.157, 0], size: [0.032, 0.032] },
                        { at: [0.203, 0.157, 0], size: [0.026, 0.026] },
                    ],
                    { sides: 7, start: 0, end: 0.006 },
                ),
                () => color(0x8fd4ff),
            ),
        ],
    },
});

/** A cord with a pouch full of moss and embers. */
export const createPouchBelt = ({ main, trim }: Dyes): Garment => ({
    slot: 'waist',
    add: {
        hips: [
            createBand(0.157, 0.026, WAIST, LEATHER),
            atHip([
                createTube(
                    [
                        [-0.1, 0, 0.045, 0.045, 0.034],
                        [-0.05, 0, 0.07, 0.065, 0.05],
                        [0.02, 0, 0.055, 0.052, 0.042],
                        [0.045, 0, 0.034, 0.034, 0.028],
                        [0.07, 0, 0.05, 0.048, 0.04],
                    ],
                    7,
                    paintPlain(main),
                    { start: 0.015, end: 0 },
                ),
                createTube(
                    [
                        [0.066, 0, 0.044, 0.042, 0.035],
                        [0.085, 0, 0.03, 0.03, 0.025],
                    ],
                    6,
                    paintPlain(trim),
                    { start: 0, end: 0.014 },
                ),
            ]),
        ],
    },
    shine: {
        hips: [
            atHip([
                createBlock([0.018, 0.094, 0.01], [0.016, 0.014, 0.016], color(0xff9a40)),
                createBlock([-0.014, 0.097, -0.008], [0.012, 0.012, 0.012], color(0xffb860)),
            ]),
        ],
    },
});

/** A strap that carries a steel flask, half of it frosted. */
export const createFlaskBelt = ({ main, trim }: Dyes): Garment => ({
    slot: 'waist',
    add: {
        hips: [
            createBand(0.157, 0.04, WAIST, LEATHER),
            createBlock([0.15, 0.157, 0], [0.02, 0.05, 0.05], IRON),
            atHip([
                createTube(
                    [
                        [-0.12, 0, 0.044, 0.044, 0.044],
                        [-0.02, 0, 0.0445, 0.0445, 0.0445],
                        [0.055, 0, 0.044, 0.044, 0.044],
                        [0.07, 0, 0.034, 0.034, 0.034],
                    ],
                    8,
                    // Frost on the side that looks back.
                    (corner, normal) =>
                        paintPlain(corner.x < 0 ? trim : main)(corner, normal, corner),
                ),
                createTube(
                    [
                        [0.07, 0, 0.038, 0.038, 0.038],
                        [0.115, 0, 0.035, 0.035, 0.035],
                    ],
                    8,
                    paintPlain(darken(main, 0.6)),
                ),
                createBand(-0.03, 0.022, [0.048, 0.048, 0.048], LEATHER, 8),
            ]),
        ],
    },
});

/** Wide leather with a square buckle, and a lantern of brass that is lit, hanging ahead of the right hip. */
export function createLanternBelt({ main, trim }: Dyes): Garment {
    /** How far ahead of the side, in radians, so that a hand isn’t in the way. */
    const AHEAD = 0.66;
    /** Where it hangs, out of the way of a skirt. */
    const hang = (shapes: THREE.BufferGeometry[]) =>
        placeShape(mergeShapes(shapes), [0, 0.02, 0.232], [-0.16, 0, 0]).rotateY(AHEAD);
    const dark = darken(trim, 0.62);
    return {
        slot: 'waist',
        add: {
            hips: [
                createBand(0.157, 0.056, WAIST, main),
                createBlock([0.15, 0.157, 0], [0.022, 0.07, 0.076], trim),
                createBlock([0.157, 0.157, 0], [0.016, 0.042, 0.046], darken(main, 0.8)),
                // The strap that it hangs from.
                createBlock([0, 0.142, 0.184], [0.034, 0.09, 0.02], main, [-0.4, 0, 0]).rotateY(
                    AHEAD,
                ),
                hang([
                    createBlock([0, 0.084, 0], [0.012, 0.03, 0.036], dark),
                    createTube(
                        [
                            [0.04, 0, 0.054, 0.054, 0.054],
                            [0.05, 0, 0.054, 0.054, 0.054],
                            [0.072, 0, 0.022, 0.022, 0.022],
                        ],
                        6,
                        paintPlain(trim),
                        { start: 0, end: 0.004 },
                    ),
                    createTube(
                        [
                            [-0.072, 0, 0.05, 0.05, 0.05],
                            [-0.052, 0, 0.05, 0.05, 0.05],
                            [-0.044, 0, 0.042, 0.042, 0.042],
                        ],
                        6,
                        paintPlain(trim),
                        { start: 0, end: 0 },
                    ),
                    // On every other corner, so that the glass shows between them.
                    ...[0, 1, 2].map((index) => {
                        const around = (index / 3) * Math.PI * 2;
                        return createBlock(
                            [Math.cos(around) * 0.043, -0.002, Math.sin(around) * 0.043],
                            [0.01, 0.092, 0.01],
                            dark,
                            [0, -around, 0],
                        );
                    }),
                ]),
            ],
        },
        shine: {
            hips: [
                hang([
                    createTube(
                        [
                            [-0.046, 0, 0.034, 0.034, 0.034],
                            [-0.01, 0, 0.038, 0.038, 0.038],
                            [0.042, 0, 0.03, 0.03, 0.03],
                        ],
                        6,
                        // Brightest around the flame.
                        (corner) =>
                            color(0xffc070).lerp(color(0xff8a34), Math.abs(corner.y + 0.01) / 0.06),
                    ),
                ]),
            ],
        },
    };
}

/** Rubber with thick blocks of lead strapped onto it, all the way around but for the buckle. */
export function createWeightBelt({ main, trim }: Dyes): Garment {
    const strap = darken(main, 0.8);
    return {
        slot: 'waist',
        add: {
            hips: [
                createBand(0.157, 0.07, [0.156, 0.152, 0.187], main),
                createBlock([0.152, 0.157, 0], [0.026, 0.074, 0.08], BRASS),
                createBlock([0.16, 0.157, 0], [0.018, 0.04, 0.046], strap),
                ...[0.62, 1.16, 1.7, 2.28, 2.86, -2.86, -2.28, -1.7, -1.16, -0.62].flatMap(
                    (around, index) => {
                        const at = [
                            Math.cos(around) * 0.15,
                            index % 2 ? 0.153 : 0.158,
                            Math.sin(around) * 0.184,
                        ] as const;
                        // Which way is out there, on something wider than it is deep.
                        const out = Math.atan2(at[2] / 0.184 ** 2, at[0] / 0.15 ** 2);
                        // Cast, with sloping edges.
                        const lead = createLoft(
                            [
                                { at: [-0.012, 0, 0], size: [0.066, 0.056] },
                                { at: [0.024, 0, 0], size: [0.066, 0.056] },
                                { at: [0.036, 0, 0], size: [0.052, 0.042] },
                            ],
                            { angles: SQUARE, start: 0, end: 0 },
                        );
                        const shade = darken(trim, [0.92, 1.08, 1][index % 3] ?? 1);
                        return [
                            placeShape(paintShape(lead, paintPlain(shade)), at, [0, -out, 0]),
                            placeShape(
                                createBlock([0.014, 0, 0], [0.056, 0.106, 0.02], strap),
                                at,
                                [0, -out, 0],
                            ),
                        ];
                    },
                ),
            ],
        },
    };
}

/** Wide silk under a leather belt with a big buckle and pouches, whose ends hang down and end in gold. */
export function createSashBelt({ main, trim }: Dyes): Garment {
    /** A pouch with a flap, this far around from straight ahead. */
    const createPouch = (around: number, size: number) =>
        placeShape(
            mergeShapes([
                createBlock([0, -0.02, 0], [0.05 * size, 0.1 * size, 0.1 * size], trim),
                createBlock(
                    [0.004, 0.02 * size, 0],
                    [0.058 * size, 0.05 * size, 0.11 * size],
                    darken(trim, 0.7),
                ),
                createBlock([0.034 * size, -0.002, 0], [0.012, 0.022, 0.022], BRASS),
            ]),
            [Math.cos(around) * 0.178, 0.09, Math.sin(around) * 0.212],
            [0, -around, 0.1],
        );
    return {
        slot: 'waist',
        add: {
            hips: [
                // In folds, each a little askew.
                createBand(0.2, 0.05, [0.15, 0.146, 0.18], main).rotateX(0.03),
                createBand(0.158, 0.05, [0.156, 0.152, 0.186], darken(main, 0.72)),
                createBand(0.112, 0.056, [0.156, 0.154, 0.192], main).rotateX(-0.04),
                createBand(0.158, 0.04, [0.162, 0.158, 0.192], trim),
                createBlock([0.166, 0.158, 0], [0.02, 0.074, 0.08], BRASS),
                createBlock([0.172, 0.158, 0], [0.018, 0.04, 0.044], darken(trim, 0.6)),
                createPouch(1.05, 1),
                createPouch(-0.95, 1.12),
            ],
        },
        cloth: [
            [-0.42, -0.2, 0.5],
            [-0.24, -0.06, 0.36],
        ].map(([from = 0, to = 0, long = 0], index) => ({
            ...{ from, to, columns: 3, stiffness: 1.2, legRoom: 0.19 },
            rows: createSkirtRows(long, 0.05, 0.04 + index * 0.012),
            paint: (_column: number, row: number, isInside: boolean) =>
                row >= 4 ? darken(BRASS, 1.15) : darken(main, isInside ? 0.5 : 1 - 0.3 * index),
        })),
    };
}
