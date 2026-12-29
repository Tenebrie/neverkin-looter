import * as THREE from 'three/webgpu';
import type { ClothRow, ClothStar } from '../cloth.ts';
import type { Paint } from '../loftShapes.ts';
import { createLoft, createUpright, paintShape, placeShape, ramp } from '../loftShapes.ts';

type Three = readonly [number, number, number];

/** Reused by every painter, which hands it back before the next call. */
const paint = new THREE.Color();

/** What an item's garment is made of. Muted: the light brings the rest, see docs/artDirection.md. */
export interface Dyes {
    /** Most of it. */
    main: THREE.Color;
    /** Hems, patches, cuffs. */
    trim: THREE.Color;
}

export const color = (hex: number) => new THREE.Color(hex);
export const darken = (one: THREE.Color, by: number) => one.clone().multiplyScalar(by);

export const LEATHER = color(0x33261f);
export const IRON = color(0x4a4a50);
export const BRASS = color(0x9c7a42);
export const COPPER = color(0xa05a34);

/** One colour, a little darker where it looks down. */
export const paintPlain =
    (one: THREE.Color, dark = 0.3): Paint =>
    (_corner, normal) =>
        paint.copy(one).multiplyScalar(1 - dark * ramp(normal.y, 0, -0.9));

/** The four corners of a bar, and those of a thin strip, as `LoftOptions.angles`. */
export const SQUARE = [0.785, 2.356, 3.927, 5.498];
export const FLAT = [1.3, Math.PI - 1.3, Math.PI + 1.3, Math.PI * 2 - 1.3];

/** A block, painted, `size` along x, y and z. */
export function createBlock(at: Three, size: Three, one: THREE.Color, turn: Three = [0, 0, 0]) {
    const [deep, tall, wide] = size.map((length) => length / 2) as [number, number, number];
    // Its corners are on a circle, as far out as those of the block.
    const block = createLoft(
        [
            { at: [-deep, 0, 0], size: [tall * Math.SQRT2, wide * Math.SQRT2] },
            { at: [deep, 0, 0], size: [tall * Math.SQRT2, wide * Math.SQRT2] },
        ],
        { angles: SQUARE, start: 0, end: 0 },
    );
    return paintShape(placeShape(block, at, turn), paintPlain(one));
}

/** Rings along y, each reaching as far forward, back and to the sides, painted. */
export const createTube = (
    rings: Parameters<typeof createUpright>[0],
    sides: number,
    how: Paint,
    ends: Parameters<typeof createUpright>[2] = { start: 0, end: 0 },
) => paintShape(createUpright(rings, sides, ends), how);

/** A ribbon around something, `tall` high at height `y`. */
export const createBand = (
    y: number,
    tall: number,
    [front, back, side]: Three,
    one: THREE.Color,
    sides = 10,
) =>
    createTube(
        [
            [y - tall / 2, 0, front, back, side],
            [y + tall / 2, 0, front * 0.99, back * 0.99, side * 0.99],
        ],
        sides,
        paintPlain(one),
    );

/** A collar that stands up at the back and sides, of cloth outside and lining inside. */
export const createCollar = (tall: number, cloth: THREE.Color, lining: THREE.Color) =>
    [-1.25, -0.63, 0, 0.63, 1.25].map((turn) => {
        const [x, z] = [-Math.cos(turn), Math.sin(turn)];
        return paintShape(
            createLoft(
                [
                    { at: [x * 0.072, 0.54, z * 0.08], size: [0.05, 0.036] },
                    { at: [x * 0.1, 0.54 + tall * 0.6, z * 0.112], size: [0.05, 0.046] },
                    { at: [x * 0.125, 0.54 + tall, z * 0.14], size: [0.03, 0.034] },
                ],
                { up: [x, 0.3, z], angles: FLAT, start: 0, end: 0.012 },
            ),
            (_corner, normal, middle) =>
                paint.copy(normal.x * middle.x + normal.z * middle.z < 0 ? lining : cloth),
        );
    });

/** Rows of a sheet around the hips that flares out on its way down, ending in a narrow hem. */
export function createSkirtRows(length: number, flare: number, looser = 0): ClothRow[] {
    const top = 0.15;
    const row = (part: number): ClothRow => {
        // Round over the hips first, and then straight out.
        const over = 1 - (1 - Math.min(1, part / 0.4)) ** 2;
        const wide = 0.06 * over + flare * part + looser;
        return {
            y: top - length * part,
            front: 0.112 + wide * 0.85,
            back: 0.112 + wide,
            side: 0.142 + wide * 0.95,
        };
    };
    const hem = 1 - 0.035 / length;
    return [0, 0.12, 0.3, 0.58, 0.85, hem, 1].map(row);
}

/** What a star chart is drawn with. */
const STARLIGHT = [0xeaf0ff, 0xbcd4ff, 0xffdf9e].map(color);
/** From 0 to 1, always the same for the same number. */
const scatter = (seed: number) => {
    const hash = Math.sin(seed * 127.1) * 43758.5453;
    return hash - Math.floor(hash);
};

/** Stars all over cloth, few at the top and many above its hem. */
export const scatterStars = (columns: number, rows: number): ClothStar[] =>
    // Up to one in the middle of either half of a piece, away from its folds.
    Array.from({ length: rows * columns * 2 }, (_, seed): ClothStar[] => {
        const [piece, isUpper] = [Math.floor(seed / 2), seed % 2 === 0];
        const row = Math.floor(piece / columns);
        const share = (row + 1) / rows;
        if (scatter(seed + 1) > 0.06 + 0.74 * share ** 2) return [];
        const [near, far] = [0.24 + 0.14 * scatter(seed + 500), 0.62 + 0.14 * scatter(seed + 700)];
        return [
            {
                ...{ column: piece % columns, row },
                ...(isUpper ? { across: far, down: near } : { across: near, down: far }),
                size: 0.02 + 0.022 * scatter(seed + 900) ** 2,
                color: STARLIGHT[piece % STARLIGHT.length] ?? color(0xffffff),
            },
        ];
    }).flat();
