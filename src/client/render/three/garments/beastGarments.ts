import * as THREE from 'three/webgpu';
import type { ClothSpec } from '../cloth.ts';
import { getDrapeHeight, layOnBack } from '../deerSurface.ts';
import type { Ring } from '../loftShapes.ts';
import { createBlade, createLoft, createUpright, paintShape, ramp } from '../loftShapes.ts';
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
    scatterStars,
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

/** A saddle to sit in, on a folded blanket: a deep seat, long flaps, and stirrups. */
export function createRidingSaddle({ main, trim }: Dyes): Garment {
    const dark = darken(main, 0.58);
    const seam = main.clone().lerp(color(0xe8c89a), 0.35);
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
} & Pick<ClothSpec, 'columns' | 'stiffness' | 'paint' | 'stars'>): Pick<
    Garment,
    'add' | 'shine' | 'cloth'
> {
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

/** The same cut in a night sky, whose stars gather above a gilded hem. */
export const createStarCaparison = ({ main, trim }: Dyes): Garment => ({
    slot: 'back',
    ...createDrape({
        ...{ hem: { front: 1.05, back: 0.69 }, folds: 0.06, columns: 32, stiffness: 1.1 },
        strip: { width: 0.05, color: trim },
        paint: (column, row, isInside) =>
            paint
                .copy(row === 6 ? trim : main)
                .multiplyScalar(isInside ? 0.45 : column % 2 ? 0.8 : 1.1),
        stars: scatterStars(32, 6),
    }),
});

/**
 * A low saddle that things are fixed to, with an edge of metal or thread. Nobody sits on it. `thick` is how much
 * further out it lies than on a plain pad, in metres.
 */
const createPackSaddle = (leather: THREE.Color, edge: THREE.Color, thick = 0) => {
    const dark = darken(leather, 0.7);
    return [
        createGirth(0.02, darken(leather, 0.55)),
        paintShape(
            createLoft(
                [
                    { at: [-0.22, 0.15, 0], size: [0.024, 0.1], below: 0.09 },
                    { at: [-0.17, 0.115, 0], size: [0.026, 0.15], below: 0.08 },
                    { at: [-0.05, 0.085, 0], size: [0.028, 0.165], below: 0.07 },
                    { at: [0.08, 0.095, 0], size: [0.028, 0.14], below: 0.07 },
                    { at: [0.16, 0.14, 0], size: [0.024, 0.085], below: 0.09 },
                ],
                { sides: 10, start: 0.012, end: 0.012 },
            ),
            paintPlain(leather, 0.45),
        ),
        ...SIDES.flatMap((side) => [
            createFlap(
                side,
                [
                    [-0.01, 0.075 + thick, 0.13, 0.19],
                    [-0.01, 0.02, 0.268 + thick, 0.19],
                    [0, -0.09, 0.303 + thick, 0.175],
                    [0.005, -0.18, 0.309 + thick, 0.14],
                ],
                edge,
            ),
            createFlap(
                side,
                [
                    [-0.01, 0.085 + thick, 0.13, 0.172],
                    [-0.01, 0.028, 0.278 + thick, 0.172],
                    [0, -0.09, 0.314 + thick, 0.157],
                    [0.005, -0.163, 0.32 + thick, 0.122],
                ],
                dark,
            ),
        ]),
    ];
};

/** What the flags say, as they are flown from ships: a colour each, or two. */
const SIGNALS = [
    [0xa5443a, 0xa5443a],
    [0xcfc6b0, 0x3d668c],
    [0xc79a42, 0xc79a42],
    [0x3d668c, 0xcfc6b0],
    [0xc79a42, 0xa5443a],
].map((pair) => pair.map(color));

/** On a pad with piping, with a line of signal flags along each side. */
export function createSignalSaddle({ main, trim }: Dyes): Garment {
    const [piping, leather, cord] = [color(0xc9bfa6), color(0x4a3022), color(0x8d8064)];
    /** How low the line hangs, from one end at -1 to the other at 1. */
    const sag = (along: number) => -0.075 - 0.035 * (1 - along ** 2);
    const createLine = (side: number) =>
        paintShape(
            createLoft(
                [-1, -0.5, 0, 0.5, 1].map((along) => ({
                    at: [along * 0.27, sag(along), side * 0.345] as const,
                    size: [0.007, 0.007] as const,
                })),
                { sides: 4, start: 0, end: 0 },
            ),
            paintPlain(cord),
        );
    /** Square, and swung out a little at the bottom, each by its own. */
    const createFlag = (side: number, index: number) => {
        const x = (index - 2) * 0.104;
        const out = 0.016 + 0.014 * ((index * 2) % 3);
        const top = sag(x / 0.27);
        const [upper = trim, lower = trim] = SIGNALS[(index + (side > 0 ? 0 : 2)) % 5] ?? [];
        const half = (from: number, to: number, one: THREE.Color) =>
            createFlap(
                side,
                [from, to].map((down) => [
                    x + 0.006 * (index % 2 ? 1 : -1) * down,
                    top - down * 0.115,
                    0.347 + out * down,
                    0.046,
                ]),
                one,
                0.012,
            );
        return [half(0, 0.5, upper), half(0.5, 1, lower)];
    };
    return {
        slot: 'back',
        add: {
            beastBack: [
                createPad(main, 0.6),
                ...createPackSaddle(leather, trim, 0.01),
                ...SIDES.flatMap((side) => [
                    // The pad hangs down behind the flags.
                    createFlap(
                        side,
                        [
                            [0, 0.05, 0.17, 0.285],
                            [0, 0.008, 0.266, 0.31],
                            [0, -0.12, 0.292, 0.31],
                            [0, -0.285, 0.296, 0.3],
                        ],
                        piping,
                    ),
                    createFlap(
                        side,
                        [
                            [0, 0.058, 0.17, 0.27],
                            [0, 0.012, 0.274, 0.295],
                            [0, -0.12, 0.3, 0.295],
                            [0, -0.268, 0.304, 0.285],
                        ],
                        main,
                    ),
                    createLine(side),
                    ...[0, 1, 2, 3, 4].flatMap((index) => createFlag(side, index)),
                    // What the line is tied to.
                    ...[-1, 1].map((end) =>
                        createBlock([end * 0.272, -0.07, side * 0.327], [0.03, 0.03, 0.06], trim),
                    ),
                ]),
            ],
        },
    };
}

/** Air for a dive: a tank of copper along each side, and a hose that arches from one to the other. */
export function createTankSaddle({ main, trim }: Dyes): Garment {
    const [strap, ribs] = [darken(main, 0.75), darken(main, 1.5)];
    const TANK = { y: -0.1, z: 0.355, radius: 0.105 };
    /** Along the hose, from the valve at one side to the one at the other. */
    const hose = Array.from({ length: 27 }, (_, index): Ring => {
        const thick = index % 2 ? 0.036 : 0.026;
        const around = (index / 26) * Math.PI;
        return {
            at: [-0.17, 0.08 + 0.23 * Math.sin(around), -Math.cos(around) * TANK.z],
            size: [thick, thick],
        };
    });
    return {
        slot: 'back',
        add: {
            beastBack: [
                createPad(main, 0.56),
                createGirth(0.14, strap),
                createGirth(-0.14, strap),
                paintShape(
                    createLoft(hose, { up: [1, 0, 0], sides: 7, start: 0, end: 0 }),
                    (_corner, normal) => paint.copy(ribs).multiplyScalar(0.8 + 0.35 * normal.y),
                ),
                ...SIDES.flatMap((side) => [
                    // Round at both ends, and riveted together in the middle.
                    paintShape(
                        createLoft(
                            [
                                [-0.35, 0.05],
                                [-0.32, 0.085],
                                [-0.26, TANK.radius],
                                [0.22, TANK.radius],
                                [0.28, 0.085],
                                [0.31, 0.05],
                            ].map(([x = 0, wide = 0]) => ({
                                at: [x, TANK.y, side * TANK.z] as const,
                                size: [wide, wide] as const,
                            })),
                            { sides: 10, start: 0.012, end: 0.012 },
                        ),
                        paintPlain(trim, 0.4),
                    ),
                    ...[-0.14, 0.14].map((x) =>
                        paintShape(
                            createLoft(
                                [-0.022, 0.022].map((along) => ({
                                    at: [x + along, TANK.y, side * TANK.z] as const,
                                    size: [TANK.radius + 0.009, TANK.radius + 0.009] as const,
                                })),
                                { sides: 10, start: 0, end: 0 },
                            ),
                            paintPlain(strap),
                        ),
                    ),
                    // The valve, with a wheel to close it.
                    createTube(
                        [
                            [-0.01, 0, 0.044, 0.044, 0.044],
                            [0.03, 0, 0.044, 0.044, 0.044],
                            [0.04, 0, 0.034, 0.034, 0.034],
                            [0.085, 0, 0.034, 0.034, 0.034],
                        ],
                        8,
                        paintPlain(BRASS),
                    ).translate(-0.17, 0, side * TANK.z),
                    createBlock([-0.235, 0.055, side * TANK.z], [0.09, 0.02, 0.02], BRASS),
                    createTube(
                        [
                            [-0.009, 0, 0.042, 0.042, 0.042],
                            [0.009, 0, 0.042, 0.042, 0.042],
                        ],
                        8,
                        paintPlain(darken(BRASS, 0.8)),
                    )
                        .rotateZ(Math.PI / 2)
                        .translate(-0.285, 0.055, side * TANK.z),
                ]),
            ],
        },
    };
}

/** On sheepskin, with a weather station behind: a vane, and a wheel of cups that catches the wind. */
export function createWeatherSaddle({ main, trim }: Dyes): Garment {
    const [fleece, iron] = [color(0xcdbfa2), darken(trim, 0.62)];
    /** Where the pole stands, and how high the wheel and the vane are on it. */
    const POLE = { x: -0.205, wheel: 0.43, vane: 0.6 };
    const cups = [0.5, 0.5 + (Math.PI * 2) / 3, 0.5 + (Math.PI * 4) / 3].flatMap((around) => {
        const [x, z] = [Math.cos(around), Math.sin(around)];
        const at = [POLE.x + x * 0.125, POLE.wheel, z * 0.125] as const;
        return [
            createBlock([POLE.x + x * 0.06, POLE.wheel, z * 0.06], [0.12, 0.014, 0.014], iron, [
                0,
                -around,
                0,
            ]),
            // Half a ball, open to where it turns away from.
            paintShape(
                createLoft(
                    [
                        [-0.004, 0.047],
                        [0.018, 0.042],
                        [0.036, 0.026],
                    ].map(([along = 0, wide = 0]) => ({
                        at: [at[0] - z * along, at[1], at[2] + x * along] as const,
                        size: [wide, wide] as const,
                    })),
                    { sides: 8, start: -0.026, end: 0.007 },
                ),
                (_corner, normal) =>
                    paint.copy(trim).multiplyScalar(normal.x * -z + normal.z * x < -0.3 ? 0.45 : 1),
            ),
        ];
    });
    return {
        slot: 'back',
        add: {
            beastBack: [
                createPad(fleece, 0.6),
                ...createPackSaddle(main, darken(main, 1.5), 0.022),
                ...SIDES.map((side) =>
                    // Thick, and cut in the shape of a skin.
                    createFlap(
                        side,
                        [
                            [0, 0.056, 0.17, 0.27],
                            [0, 0.018, 0.268, 0.3],
                            [0, -0.1, 0.29, 0.32],
                            [0, -0.21, 0.29, 0.3],
                            [0.01, -0.27, 0.288, 0.22],
                        ],
                        fleece,
                        0.03,
                    ),
                ),
                createTube(
                    [
                        [0.12, 0, 0.045, 0.045, 0.045],
                        [0.165, 0, 0.045, 0.045, 0.045],
                        [0.185, 0, 0.024, 0.024, 0.024],
                    ],
                    8,
                    paintPlain(trim),
                ).translate(POLE.x, 0, 0),
                createTube(
                    [
                        [0.17, 0, 0.013, 0.013, 0.013],
                        [POLE.vane + 0.03, 0, 0.011, 0.011, 0.011],
                    ],
                    6,
                    paintPlain(trim),
                ).translate(POLE.x, 0, 0),
                createTube(
                    [
                        [POLE.wheel - 0.02, 0, 0.026, 0.026, 0.026],
                        [POLE.wheel + 0.02, 0, 0.026, 0.026, 0.026],
                    ],
                    6,
                    paintPlain(iron),
                ).translate(POLE.x, 0, 0),
                ...cups,
                // The arrow, which points ahead.
                createBlock([POLE.x, POLE.vane, 0], [0.26, 0.016, 0.016], trim),
                paintShape(
                    createLoft(
                        [
                            { at: [POLE.x + 0.11, POLE.vane, 0], size: [0.052, 0.012] },
                            { at: [POLE.x + 0.115, POLE.vane, 0], size: [0.052, 0.012] },
                        ],
                        { sides: 4, start: 0, end: 0.09 },
                    ),
                    paintPlain(trim),
                ),
                paintShape(
                    createLoft(
                        [
                            { at: [POLE.x - 0.17, POLE.vane, 0], size: [0.075, 0.008] },
                            { at: [POLE.x - 0.07, POLE.vane, 0], size: [0.03, 0.008] },
                        ],
                        { angles: SQUARE, start: 0, end: 0 },
                    ),
                    paintPlain(trim),
                ),
            ],
        },
    };
}

/** Quilted, with a hive of two drawers under a little roof at each side, out of which honey runs. */
export function createHiveSaddle({ main, trim }: Dyes): Garment {
    const [wood, leather] = [color(0x8a5c2c), color(0x4a3022)];
    const HIVE = { y: -0.13, z: 0.4 };
    return {
        slot: 'back',
        add: {
            beastBack: [
                createPad(main, 0.6),
                createGirth(0.2, leather),
                createGirth(-0.2, leather),
                ...SIDES.flatMap((side) => [
                    // Trimmed all around, as what is on top is a little smaller.
                    createFlap(
                        side,
                        [
                            [0, 0.05, 0.17, 0.3],
                            [0, 0.008, 0.266, 0.33],
                            [0, -0.12, 0.292, 0.33],
                            [0, -0.33, 0.296, 0.32],
                        ],
                        trim,
                    ),
                    createFlap(
                        side,
                        [
                            [0, 0.058, 0.17, 0.285],
                            [0, 0.012, 0.274, 0.312],
                            [0, -0.12, 0.3, 0.312],
                            [0, -0.305, 0.304, 0.3],
                        ],
                        main,
                    ),
                    ...[0.075, -0.075].map((up) =>
                        createBlock(
                            [0, HIVE.y + up, side * HIVE.z],
                            [0.27, 0.135, 0.17],
                            darken(wood, up > 0 ? 1.1 : 0.95),
                        ),
                    ),
                    createBlock([0, HIVE.y, side * HIVE.z], [0.285, 0.02, 0.185], leather),
                    // A board to land on, and the way in above it.
                    createBlock([0, HIVE.y - 0.13, side * 0.5], [0.15, 0.014, 0.05], wood),
                    createBlock([0, HIVE.y - 0.105, side * 0.486], [0.09, 0.022, 0.008], leather),
                    createBlock([0, HIVE.y + 0.075, side * 0.488], [0.05, 0.022, 0.014], BRASS),
                    ...[-1, 1].map((end) =>
                        createBlock(
                            [end * 0.082, HIVE.y + 0.19, side * HIVE.z],
                            [0.2, 0.026, 0.22],
                            darken(trim, 0.8),
                            [0, 0, -end * 0.5],
                        ),
                    ),
                    ...[
                        [-0.1, 0.1],
                        [-0.055, 0.055],
                        [0.085, 0.075],
                    ].map(([x = 0, long = 0]) =>
                        createBlock(
                            [x, HIVE.y - long / 2, side * 0.488],
                            [0.024, long, 0.012],
                            color(0xe0941c),
                        ),
                    ),
                ]),
            ],
        },
    };
}

/** A hooded falcon, which sits upright and looks along x, with its feet at 0. */
function createHoodedFalcon(hood: THREE.Color): THREE.BufferGeometry[] {
    const [slate, tail] = [color(0x3f5064), color(0x2a3646)];
    const [breast, bars] = [color(0xd9cdb4), color(0x6e5a48)];
    const leather = color(0x4a2f20);
    const wing = (side: number) =>
        createLoft(
            [
                { at: [0.035, 0.27, side * 0.07], size: [0.045, 0.022] },
                { at: [-0.01, 0.2, side * 0.096], size: [0.072, 0.024] },
                { at: [-0.06, 0.1, side * 0.088], size: [0.06, 0.02] },
                { at: [-0.12, 0.0, side * 0.05], size: [0.03, 0.012] },
            ],
            { up: [1, 0.5, 0], sides: 6, start: 0.012, end: 0.06 },
        );
    return [
        paintShape(
            createUpright(
                [
                    [0.02, -0.03, 0.045, 0.05, 0.05],
                    [0.09, -0.015, 0.082, 0.075, 0.08],
                    [0.18, 0.0, 0.098, 0.08, 0.094],
                    [0.26, 0.01, 0.078, 0.066, 0.078],
                    [0.305, 0.015, 0.055, 0.05, 0.056],
                ],
                9,
                { start: 0.02, end: 0 },
            ),
            (_corner, normal, middle) => {
                if (normal.x < 0.2) return paint.copy(slate);
                return paint
                    .copy(Math.floor(middle.y / 0.03) % 2 ? breast : bars)
                    .lerp(breast, 0.45);
            },
        ),
        ...SIDES.map((side) =>
            paintShape(wing(side), (corner, normal) =>
                paint
                    .copy(slate)
                    .lerp(tail, ramp(corner.y, 0.2, 0))
                    .multiplyScalar(1 + 0.2 * normal.y),
            ),
        ),
        // Its tail, past the perch.
        paintShape(
            createLoft(
                [
                    { at: [-0.075, 0.04, 0], size: [0.018, 0.034] },
                    { at: [-0.135, -0.06, 0], size: [0.012, 0.044] },
                    { at: [-0.17, -0.13, 0], size: [0.008, 0.046] },
                ],
                { up: [-1, 0.4, 0], angles: FLAT, start: 0, end: 0.01 },
            ),
            paintPlain(tail),
        ),
        // The hood, and the tuft that it is taken off by.
        paintShape(
            createUpright(
                [
                    [0.285, 0.02, 0.054, 0.052, 0.056],
                    [0.33, 0.026, 0.064, 0.056, 0.06],
                    [0.37, 0.024, 0.048, 0.044, 0.046],
                ],
                8,
                { start: 0, end: 0.012 },
            ),
            paintPlain(hood),
        ),
        createTube(
            [
                [0.283, 0.02, 0.058, 0.056, 0.06],
                [0.3, 0.021, 0.06, 0.058, 0.062],
            ],
            8,
            paintPlain(BRASS),
        ),
        ...[-0.5, 0, 0.5].map((lean, index) =>
            paintShape(
                createBlade(
                    [0.015, 0.375, 0],
                    [-0.03 - 0.01 * index, 0.47, lean * 0.07],
                    0.018,
                    [1, 0, 0],
                ),
                () => paint.setHex([0xb9c45a, 0xe4d8bd, 0xb4392c][index] ?? 0xe4d8bd),
            ),
        ),
        // The beak comes out of it.
        paintShape(
            createLoft(
                [
                    { at: [0.075, 0.328, 0], size: [0.02, 0.017] },
                    { at: [0.1, 0.318, 0], size: [0.014, 0.01] },
                ],
                { sides: 5, start: 0, end: 0.018 },
            ),
            paintPlain(color(0xc89a3c)),
        ),
        ...SIDES.flatMap((side) => [
            createBlock([0.0, 0.02, side * 0.035], [0.035, 0.06, 0.03], breast),
            createBlock([0.02, 0.002, side * 0.035], [0.07, 0.022, 0.034], color(0xc89a3c)),
            // Its jesses, which hang down from the perch.
            createBlock([0.045, -0.07, side * 0.035], [0.008, 0.13, 0.012], leather, [0, 0, 0.12]),
        ]),
    ];
}

/** A cloth with bells along its hem, and on it a perch, on which a falcon sits in its hood. */
export function createFalconPerch({ main, trim }: Dyes): Garment {
    const [wood, leather] = [color(0x6e4a2c), color(0x4a2f20)];
    const PERCH = { x: -0.24, y: 0.17 };
    return {
        slot: 'back',
        add: {
            beastBack: [
                createPad(darken(main, 0.85), 0.66),
                createGirth(0.2, leather),
                ...SIDES.flatMap((side) => [
                    createFlap(
                        side,
                        [
                            [0, 0.05, 0.17, 0.33],
                            [0, 0.008, 0.266, 0.37],
                            [0, -0.12, 0.292, 0.38],
                            [-0.02, -0.33, 0.298, 0.36],
                        ],
                        trim,
                    ),
                    createFlap(
                        side,
                        [
                            [0, 0.058, 0.17, 0.32],
                            [0, 0.012, 0.274, 0.345],
                            [0, -0.12, 0.3, 0.35],
                            [-0.015, -0.29, 0.306, 0.33],
                        ],
                        main,
                    ),
                    ...[-0.32, -0.16, 0, 0.16, 0.28].map((x) =>
                        createTube(
                            [
                                [-0.4, 0, 0.026, 0.026, 0.026],
                                [-0.385, 0, 0.02, 0.02, 0.02],
                                [-0.355, 0, 0.014, 0.014, 0.014],
                            ],
                            6,
                            (_corner, normal) =>
                                paint.copy(BRASS).multiplyScalar(1.25 + 0.2 * normal.y),
                            { start: 0, end: 0.012 },
                        ).translate(x, 0, side * 0.31),
                    ),
                    // The legs of the perch.
                    ...[-1, 1].map((end) =>
                        createBlock(
                            [PERCH.x + end * 0.05, 0.09, side * 0.15],
                            [0.03, 0.17, 0.03],
                            wood,
                            [0, 0, end * 0.35],
                        ),
                    ),
                ]),
                createBlock([PERCH.x, PERCH.y - 0.02, 0], [0.05, 0.05, 0.42], wood),
                createBlock([PERCH.x, PERCH.y - 0.015, 0], [0.064, 0.062, 0.2], leather),
                ...SIDES.map((side) =>
                    createBlock(
                        [PERCH.x, PERCH.y - 0.02, side * 0.215],
                        [0.062, 0.062, 0.03],
                        BRASS,
                    ),
                ),
                ...createHoodedFalcon(color(0x9c2f26)).map((one) =>
                    one.scale(1.45, 1.45, 1.45).translate(PERCH.x, PERCH.y + 0.02, 0),
                ),
            ],
        },
    };
}
