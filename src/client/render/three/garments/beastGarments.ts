import * as THREE from 'three/webgpu';
import type { ClothSpec } from '../cloth.ts';
import { getDrapeHeight, layOnBack } from '../deerSurface.ts';
import { createBlade, createLoft, paintShape, ramp } from '../loftShapes.ts';
import type { Garment } from '../personShapes.ts';
import type { Dyes } from './garmentShapes.ts';
import {
    BRASS,
    color,
    createBlock,
    createTube,
    darken,
    FLAT,
    IRON,
    paintPlain,
    SQUARE,
} from './garmentShapes.ts';

// For the back of a deer. The middle of the back is at 0, x runs along it, and the sides are 0.25 away.

const SIDES = [-1, 1] as const;
const paint = new THREE.Color();
/** The corners of a drape's strip along the spine, from the tail to the waist. */
const STRIP = [-0.56, -0.48, -0.4, -0.3, -0.2, -0.1, 0, 0.08, 0.16];
/** How far a drape reaches behind its slit, down to the root of her tail. */
const TO_TAIL = 0.14;
/** How far around the arc of a drape's hem goes until it is at its longest, where 1 is at her tail. */
const ARC = 0.65;
/** How wide a drape's hem is. */
const HEM = 0.04;

/** A pad over the back that everything else rests on. */
const createPad = (one: THREE.Color, long = 0.5) =>
    paintShape(
        createLoft(
            [
                { at: [-long / 2, -0.02, 0], size: [0.07, 0.275], below: 0.1 },
                { at: [0, -0.02, 0], size: [0.078, 0.285], below: 0.1 },
                { at: [long / 2, -0.02, 0], size: [0.075, 0.28], below: 0.1 },
            ],
            { sides: 12, start: 0, end: 0 },
        ),
        paintPlain(one),
    );

/** Bags of a courier, with tape that shines in headlights, and a parcel on top. */
export const createPanniers = ({ main, trim }: Dyes): Garment => {
    const card = color(0x8a6a48);
    return {
        slot: 'back',
        add: {
            beastBack: [
                createPad(darken(main, 0.45), 0.36),
                createBlock([0, 0.125, 0], [0.28, 0.14, 0.22], card, [0, 0.12, 0]),
                createBlock([0, 0.127, 0], [0.03, 0.144, 0.225], trim, [0, 0.12, 0]),
                ...SIDES.flatMap((side) => [
                    createBlock([0, -0.2, side * 0.35], [0.42, 0.34, 0.15], main),
                    createBlock([0, -0.075, side * 0.36], [0.44, 0.12, 0.165], darken(main, 0.6)),
                    createBlock([0, -0.24, side * 0.355], [0.425, 0.035, 0.155], trim),
                ]),
            ],
        },
    };
};

/** Willow baskets full of seedlings. */
export function createBaskets({ main, trim }: Dyes): Garment {
    const greens = [color(0x5f7f3c), color(0x7c9a4c), color(0x476636)];
    return {
        slot: 'back',
        add: {
            beastBack: [
                createPad(trim, 0.4),
                ...SIDES.flatMap((side) => [
                    createTube(
                        [
                            [-0.36, 0, 0.13, 0.13, 0.075],
                            [-0.28, 0, 0.165, 0.165, 0.095],
                            [-0.2, 0, 0.18, 0.18, 0.105],
                            [-0.12, 0, 0.19, 0.19, 0.11],
                            [-0.05, 0, 0.2, 0.2, 0.115],
                            [-0.03, 0, 0.21, 0.21, 0.125],
                        ],
                        9,
                        // Woven: light and dark in turns, around and down.
                        (_corner, normal, middle) => {
                            const turn = Math.floor((Math.atan2(normal.z, normal.x) * 9) / 6.283);
                            const isDark = (turn + Math.floor(middle.y / 0.08)) & 1;
                            return paint.copy(main).multiplyScalar(isDark ? 0.72 : 1.05);
                        },
                        { start: 0.01, end: -0.03 },
                    ).translate(0, 0, side * 0.385),
                    ...[-0.12, -0.05, 0.03, 0.1, 0.14].map((x, index) => {
                        const lean = ((index * 7) % 5) / 5 - 0.4;
                        return paintShape(
                            createBlade(
                                [x, -0.06, side * (0.36 + (index % 2) * 0.05)],
                                [x + lean * 0.12, 0.09 + (index % 3) * 0.045, side * 0.42],
                                0.045,
                                [1, 0, 0],
                            ),
                            (_corner, normal) =>
                                paint
                                    .copy(greens[index % 3] ?? trim)
                                    .multiplyScalar(0.9 + 0.25 * normal.y),
                        );
                    }),
                ]),
            ],
        },
    };
}

/** A small bar: racks of bottles, a counter that folds out, and a rail of brass. */
export function createPortableBar({ main, trim }: Dyes): Garment {
    const wood = color(0x5a3a26);
    const bottles = [0x3f6a48, 0x8a4a2a, 0x486a86, 0x7a2f3c].map(color);
    return {
        slot: 'back',
        add: {
            beastBack: [
                createPad(main, 0.56),
                createBlock([0, 0.075, 0], [0.5, 0.045, 0.3], wood),
                ...SIDES.flatMap((side) => [
                    createBlock([0, -0.3, side * 0.345], [0.52, 0.035, 0.16], wood),
                    createBlock([0, -0.19, side * 0.42], [0.52, 0.025, 0.018], trim),
                    createBlock([-0.25, -0.13, side * 0.345], [0.025, 0.36, 0.15], wood),
                    createBlock([0.25, -0.13, side * 0.345], [0.025, 0.36, 0.15], wood),
                    ...[-0.17, -0.06, 0.05, 0.16].map((x, index) =>
                        createTube(
                            [
                                [-0.28, 0, 0.042, 0.042, 0.042],
                                [-0.13, 0, 0.042, 0.042, 0.042],
                                [-0.085, 0, 0.017, 0.017, 0.017],
                                [-0.03 + (index % 2) * 0.02, 0, 0.017, 0.017, 0.017],
                            ],
                            6,
                            paintPlain(bottles[(index + (side + 1)) % 4] ?? trim),
                        ).translate(x, 0, side * 0.35),
                    ),
                    createBlock([-0.22, 0.125, side * 0.13], [0.02, 0.09, 0.02], BRASS),
                    createBlock([0.22, 0.125, side * 0.13], [0.02, 0.09, 0.02], BRASS),
                    createBlock([0, 0.17, side * 0.13], [0.48, 0.02, 0.02], BRASS),
                ]),
                // One is open.
                createTube(
                    [
                        [0.095, 0, 0.04, 0.04, 0.04],
                        [0.2, 0, 0.04, 0.04, 0.04],
                        [0.245, 0, 0.015, 0.015, 0.015],
                        [0.29, 0, 0.015, 0.015, 0.015],
                    ],
                    6,
                    paintPlain(bottles[1] ?? trim),
                ).translate(-0.1, 0, 0.03),
            ],
        },
    };
}

/** A coil of cable on a pad, with tools along its edge. */
export function createCableSaddle({ main, trim }: Dyes): Garment {
    const ring = (y: number, radius: number) => {
        const shape = new THREE.TorusGeometry(radius, 0.032, 5, 11).toNonIndexed();
        shape.deleteAttribute('uv');
        shape.computeVertexNormals();
        return paintShape(shape.rotateX(Math.PI / 2).translate(0, y, 0), paintPlain(trim));
    };
    return {
        slot: 'back',
        add: {
            beastBack: [
                createPad(main, 0.52),
                ring(0.08, 0.17),
                ring(0.125, 0.16),
                ring(0.17, 0.17),
                createBlock([0, 0.12, 0], [0.42, 0.17, 0.035], darken(main, 0.45)),
                ...SIDES.flatMap((side) => [
                    createBlock([0, -0.1, side * 0.285], [0.5, 0.05, 0.03], darken(main, 0.45)),
                    // A wrench, a hammer, and a roll of tape.
                    createBlock([-0.15, -0.22, side * 0.3], [0.035, 0.24, 0.025], IRON),
                    createBlock([-0.15, -0.34, side * 0.3], [0.075, 0.05, 0.03], IRON),
                    createBlock([0.02, -0.2, side * 0.3], [0.03, 0.2, 0.03], color(0x6a4a30)),
                    createBlock([0.02, -0.31, side * 0.3], [0.11, 0.05, 0.045], IRON),
                    createBlock([0.16, -0.17, side * 0.3], [0.09, 0.09, 0.035], color(0x26262a)),
                ]),
            ],
        },
    };
}

/** Where the hips of whoever sits in a saddle are, seen from the middle of her back. */
export const SADDLE_SEAT = [-0.1, 0.2, 0] as const;

/** A strap all around her, seen from the middle of her back. */
const createGirth = (x: number, one: THREE.Color) =>
    paintShape(
        createLoft(
            Array.from({ length: 17 }, (_, index) => {
                const around = (index / 16) * Math.PI * 2;
                return {
                    at: [x, -0.225 + 0.268 * Math.cos(around), 0.262 * Math.sin(around)] as const,
                    size: [0.032, 0.009] as const,
                };
            }),
            { up: [1, 0, 0], angles: SQUARE },
        ),
        paintPlain(one),
    );

/** A saddle to sit in, on a folded blanket: a deep seat, long flaps, and stirrups. */
export function createRidingSaddle({ main, trim }: Dyes): Garment {
    const dark = darken(main, 0.58);
    const seam = main.clone().lerp(color(0xe8c89a), 0.35);
    /** Leather or wool that hangs down at a side, by how far down, out and wide it is, all from the spine. */
    const createFlap = (
        side: number,
        rows: readonly (readonly [x: number, y: number, z: number, wide: number])[],
        one: THREE.Color,
        thick = 0.014,
    ) =>
        paintShape(
            createLoft(
                rows.map(([x, y, z, wide]) => ({ at: [x, y, side * z], size: [thick, wide] })),
                { up: [0, 0.2, side], angles: FLAT, start: 0, end: 0 },
            ),
            paintPlain(one),
        );
    return {
        slot: 'back',
        add: {
            beastBack: [
                createPad(trim, 0.58),
                createGirth(0.03, darken(main, 0.4)),
                // What the seat rests on.
                paintShape(
                    createLoft(
                        [
                            { at: [-0.25, 0.075, 0], size: [0.03, 0.13] },
                            { at: [-0.1, 0.07, 0], size: [0.03, 0.17] },
                            { at: [0.08, 0.075, 0], size: [0.04, 0.15] },
                            { at: [0.18, 0.085, 0], size: [0.045, 0.1] },
                        ],
                        { sides: 10, start: 0.01, end: 0.02 },
                    ),
                    paintPlain(dark),
                ),
                // The seat: high behind, deep in the middle, and up again to the pommel.
                paintShape(
                    createLoft(
                        [
                            { at: [-0.3, 0.225, 0], size: [0.022, 0.1] },
                            { at: [-0.27, 0.18, 0], size: [0.03, 0.145] },
                            { at: [-0.2, 0.128, 0], size: [0.032, 0.16] },
                            { at: [-0.1, 0.108, 0], size: [0.03, 0.15] },
                            { at: [0.01, 0.112, 0], size: [0.032, 0.115] },
                            { at: [0.1, 0.14, 0], size: [0.036, 0.075] },
                            { at: [0.17, 0.18, 0], size: [0.034, 0.055] },
                        ],
                        { sides: 10, start: 0.012, end: 0.02 },
                    ),
                    paintPlain(main, 0.45),
                ),
                ...SIDES.flatMap((side) => [
                    createFlap(
                        side,
                        [
                            [0, 0, 0.262, 0.29],
                            [0, -0.12, 0.292, 0.29],
                            [0, -0.25, 0.294, 0.28],
                        ],
                        trim,
                    ),
                    createFlap(
                        side,
                        [
                            [0, 0.08, 0.15, 0.13],
                            [0.01, 0.01, 0.27, 0.15],
                            [0.03, -0.12, 0.312, 0.17],
                            [0.045, -0.26, 0.316, 0.165],
                            [0.05, -0.34, 0.312, 0.12],
                            [0.05, -0.375, 0.308, 0.06],
                        ],
                        dark,
                    ),
                    createFlap(
                        side,
                        [
                            [-0.01, 0.105, 0.12, 0.15],
                            [0, 0.03, 0.272, 0.15],
                            [0.01, -0.06, 0.318, 0.12],
                            [0.015, -0.1, 0.326, 0.06],
                        ],
                        main,
                    ),
                    createBlock([0.02, -0.21, side * 0.338], [0.036, 0.3, 0.012], seam),
                    // The stirrup.
                    createBlock([0.02, -0.37, side * 0.34], [0.05, 0.022, 0.026], BRASS),
                    createBlock(
                        [-0.022, -0.43, side * 0.34],
                        [0.016, 0.12, 0.026],
                        BRASS,
                        [0, 0, -0.2],
                    ),
                    createBlock(
                        [0.062, -0.43, side * 0.34],
                        [0.016, 0.12, 0.026],
                        BRASS,
                        [0, 0, 0.2],
                    ),
                    createBlock([0.02, -0.492, side * 0.34], [0.12, 0.018, 0.06], BRASS),
                    createBlock([0.13, 0.115, side * 0.095], [0.02, 0.02, 0.02], BRASS),
                ]),
            ],
        },
    };
}

/**
 * Cloth over her whole back, open for her waist and her tail, with a strip where it is sewn shut along
 * the spine. `columns` and `paint` are as in `ClothSpec`.
 */
function createDrape({
    hem,
    folds = 0,
    strip,
    ...look
}: {
    /**
     * How high above the ground it ends: in front, where her knees come up as she runs, and at its longest,
     * over her back. In between it is an arc.
     */
    hem: { front: number; back: number };
    /** How far out every other column stands at the hem, in metres, in folds that run down from the waist. */
    folds?: number;
    strip: { width: number; color: THREE.Color; shine?: THREE.Color };
} & Pick<ClothSpec, 'columns' | 'stiffness' | 'paint'>): Pick<Garment, 'add' | 'shine' | 'cloth'> {
    /** Along the spine, on top of the cloth. */
    const createStrip = (width: number, thick: number, lift: number, one: THREE.Color) =>
        paintShape(
            createLoft(
                STRIP.map((x) => ({
                    at: [x, getDrapeHeight(x) + lift, 0],
                    size: [(thick / 2) * Math.SQRT2, (width / 2) * Math.SQRT2],
                })),
                { angles: SQUARE, start: 0, end: 0 },
            ),
            paintPlain(one),
        );
    /** Down from where it is sewn on. At the back, it ends above the root of her tail, which comes out under it. */
    const lay = (around: number) => {
        const path = layOnBack(around);
        const share = Math.abs(Math.atan2(Math.sin(around), Math.cos(around))) / Math.PI;
        const raised = (1 + Math.cos(Math.PI * Math.min(1, share / ARC))) / 2;
        const isOut = Math.cos((around * look.columns) / 2) > 0;
        const full = path.measureTo(hem.back + (hem.front - hem.back) * raised);
        const behind = Math.max(0, -Math.cos(around));
        const atTail = behind ** 48;
        return {
            ...path,
            length: full + (TO_TAIL - full) * atTail,
            // Smooth over her haunches, where it is pulled apart around the tail.
            fold: isOut ? folds * ramp(behind, 0.95, 0.7) : 0,
        };
    };
    const lines = new Map<number, ReturnType<typeof lay>>();
    return {
        add: { beastBack: [createStrip(strip.width, 0.024, 0.006, strip.color)] },
        ...(strip.shine && {
            shine: {
                beastBack: [createStrip(strip.width / 5, 0.012, 0.018, strip.shine)],
            },
        }),
        cloth: [
            {
                ...{ from: 0, to: Math.PI * 2, legRoom: 0.17 },
                // From 0 to 1, evenly, with a narrow one for the hem. Where that is follows below.
                rows: [0, 1 / 7, 2 / 7, 3 / 7, 4 / 7, 5 / 7, 6 / 7, 1].map((part) => ({
                    ...{ y: -part, front: 0, back: 0, side: 0 },
                })),
                place(around, part) {
                    const line = lines.get(around) ?? lay(around);
                    lines.set(around, line);
                    const down =
                        part > 0.99
                            ? line.length
                            : (line.length - HEM) * Math.min(1, part * (7 / 6));
                    const { at, ...rest } = line.at(down);
                    at.addScaledVector(rest.out, (line.fold * down) / line.length);
                    return { at, ...rest };
                },
                ...look,
            },
        ],
    };
}

/** Rubber in thick flaps, with rivets of steel. */
export const createBarding = ({ main, trim }: Dyes): Garment => {
    const { add, ...drape } = createDrape({
        ...{ hem: { front: 1.04, back: 0.92 }, columns: 20, stiffness: 2.4 },
        strip: { width: 0.09, color: trim },
        paint: (column, row, isInside) =>
            paint
                .copy(row === 6 ? trim : main)
                .multiplyScalar(isInside ? 0.45 : column % 4 === 0 ? 0.7 : 1),
    });
    return {
        slot: 'back',
        ...drape,
        add: {
            beastBack: [
                ...(add?.beastBack ?? []),
                ...[-0.44, -0.24, -0.04, 0.12].map((x) =>
                    createBlock([x, getDrapeHeight(x) + 0.024, 0], [0.035, 0.02, 0.035], IRON),
                ),
            ],
        },
    };
};

/** Velvet down to the knees, with thread along the hem that still lights. */
export const createCaparison = ({ main, trim }: Dyes): Garment => ({
    slot: 'back',
    ...createDrape({
        ...{ hem: { front: 1.05, back: 0.69 }, folds: 0.06, columns: 32, stiffness: 1.1 },
        strip: { width: 0.06, color: trim, shine: color(0xc79aff) },
        paint: (column, row, isInside) =>
            paint
                .copy(row === 6 ? trim : main)
                .multiplyScalar(isInside ? 0.45 : column % 2 ? 0.82 : 1.05),
    }),
});
