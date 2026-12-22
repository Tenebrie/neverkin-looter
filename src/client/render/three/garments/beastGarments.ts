import * as THREE from 'three/webgpu';
import type { ClothRow } from '../cloth.ts';
import { placeOnBack } from '../deerSurface.ts';
import { createBlade, createLoft, paintShape } from '../loftShapes.ts';
import type { Garment } from '../personShapes.ts';
import type { Dyes } from './garmentShapes.ts';
import {
    BRASS,
    color,
    createBlock,
    createTube,
    darken,
    IRON,
    paintPlain,
} from './garmentShapes.ts';

// For the back of a deer. The middle of the back is at 0, x runs along it, and the sides are 0.25 away.

const SIDES = [-1, 1] as const;
const paint = new THREE.Color();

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

/** A drape's rows go down evenly, with a narrow one for the hem. `placeOnBack` says where they lie. */
const createDrapeRows = (length: number): ClothRow[] =>
    [0, 0.16, 0.32, 0.48, 0.64, 0.8, 1 - 0.04 / length, 1].map((part) => ({
        ...{ y: -length * part, front: 0, back: 0, side: 0 },
    }));

/** Shorter at both ends, where her waist and her tail are. */
const shortenEnds = (front: number, back: number) => (around: number) => {
    const ahead = Math.cos(around);
    return -(ahead > 0 ? front : back) * Math.abs(ahead) ** 3;
};

/** Rubber in thick flaps, with rivets of steel. */
export const createBarding = ({ main, trim }: Dyes): Garment => ({
    slot: 'back',
    add: {
        beastBack: [
            createBlock([-0.08, 0.068, 0], [0.74, 0.03, 0.09], trim),
            ...[-0.38, -0.2, -0.02, 0.16].map((x) =>
                createBlock([x, 0.088, 0], [0.035, 0.02, 0.035], IRON),
            ),
        ],
    },
    cloth: [
        {
            ...{ from: 0, to: Math.PI * 2, columns: 20 },
            rows: createDrapeRows(0.62),
            hem: shortenEnds(0.42, 0.3),
            place: placeOnBack,
            stiffness: 2.4,
            paint: (column, row, isInside) =>
                paint
                    .copy(row === 6 ? trim : main)
                    .multiplyScalar(isInside ? 0.45 : column % 4 === 0 ? 0.7 : 1),
        },
    ],
});

/** Velvet down to the knees, with thread along the hem that still lights. */
export const createCaparison = ({ main, trim }: Dyes): Garment => ({
    slot: 'back',
    add: { beastBack: [createBlock([-0.08, 0.066, 0], [0.76, 0.02, 0.06], trim)] },
    shine: { beastBack: [createBlock([-0.08, 0.078, 0], [0.74, 0.006, 0.012], color(0xc79aff))] },
    cloth: [
        {
            ...{ from: 0, to: Math.PI * 2, columns: 26 },
            rows: createDrapeRows(0.82),
            hem: (around) => shortenEnds(0.6, 0.45)(around) + 0.025 * Math.cos(around * 13),
            place: placeOnBack,
            stiffness: 1.1,
            paint: (column, row, isInside) =>
                paint
                    .copy(row === 6 ? trim : main)
                    .multiplyScalar(isInside ? 0.45 : column % 2 ? 0.82 : 1.05),
        },
    ],
});
