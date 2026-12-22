import * as THREE from 'three/webgpu';
import { createLoft, mergeShapes, paintShape, placeShape } from '../loftShapes.ts';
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
    LEATHER,
    paintPlain,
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
