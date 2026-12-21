import { describe, expect, it } from 'vitest';
import type { Vector } from './meshReport.ts';
import {
    colorFaces,
    FACE_SAMPLES,
    fillFromNeighbours,
    findClosest,
    findFacesToRemove,
    findPalette,
    isMeshyFiller,
    planModelFix,
    smoothLoneFaces,
    type Color,
} from './modelFixPlan.ts';

type Triangle = [Vector, Vector, Vector];

const RED: Color = [0.7, 0.1, 0.1];
const WHITE: Color = [0.9, 0.9, 0.85];
const GREEN: Color = [0.1, 0.6, 0.1];
/** Meshy's filler as it was under the trial's stall. */
const FILLER: Color = [0.5, 0.27, 0.45];

const splitQuad = ([a, b, c, d]: Vector[]): Triangle[] => [
    [a!, b!, c!],
    [a!, c!, d!],
];

/** A cube's 12 triangles, two to a side, going round counter-clockwise from outside. */
function createCube([x, y, z]: Vector, size = 1): Triangle[] {
    const at = (i: number, j: number, k: number): Vector => [
        x + i * size,
        y + j * size,
        z + k * size,
    ];
    return [
        [at(0, 0, 0), at(0, 0, 1), at(0, 1, 1), at(0, 1, 0)],
        [at(1, 0, 0), at(1, 1, 0), at(1, 1, 1), at(1, 0, 1)],
        [at(0, 0, 0), at(1, 0, 0), at(1, 0, 1), at(0, 0, 1)],
        [at(0, 1, 0), at(0, 1, 1), at(1, 1, 1), at(1, 1, 0)],
        [at(0, 0, 0), at(0, 1, 0), at(1, 1, 0), at(1, 0, 0)],
        [at(0, 0, 1), at(1, 0, 1), at(1, 1, 1), at(0, 1, 1)],
    ].flatMap(splitQuad);
}

/** A tetrahedron's 4 triangles, its right angle at `at`, going round counter-clockwise from outside. */
function createTetrahedron([x, y, z]: Vector, size: number): Triangle[] {
    const [a, b, c, d] = [
        [0, 0, 0],
        [1, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
    ].map(([i, j, k]): Vector => [x + i! * size, y + j! * size, z + k! * size]);
    return [
        [a!, b!, c!],
        [a!, c!, d!],
        [a!, d!, b!],
        [b!, d!, c!],
    ];
}

/** A flat square of two triangles, from its four corners in order. */
const createSquare = (...corners: Vector[]): Triangle[] => splitQuad(corners);

/** Corners and faces, as the worker writes them: corners in the same place are one. */
function createModel(triangles: readonly Triangle[]) {
    const points: number[] = [];
    const faces: number[] = [];
    const known = new Map<string, number>();
    for (const corner of triangles.flat()) {
        const key = corner.join(',');
        if (!known.has(key)) {
            known.set(key, known.size);
            points.push(...corner);
        }
        faces.push(known.get(key)!);
    }
    return { points, faces };
}

/** Samples for faces in these colours, each the same at every point unless given point by point. */
const paint = (colors: readonly (Color | Color[])[]) =>
    colors.flatMap((color) =>
        typeof color[0] === 'number'
            ? FACE_SAMPLES.flatMap(() => color as Color)
            : (color as Color[]).flat(),
    );

const round = (colors: Color[]) =>
    colors.map((color) => color.map((value) => Math.round(value * 1000) / 1000));

const turnOver = ([a, b, c]: Triangle): Triangle => [a, c, b];

describe('findFacesToRemove', () => {
    const cube = createCube([0, 0, 0]);

    it('removes a flat open sheet lying on the ground apart from the rest', () => {
        // 0.1 from the cube: apart, but nearer than the mesh report's loose pieces.
        const sheet = createSquare([1.1, 0, 0], [1.1, 0, 0.5], [1.6, 0, 0.5], [1.6, 0, 0]);
        const { points, faces } = createModel([...cube, ...sheet]);
        expect(findFacesToRemove(points, faces)).toEqual({
            removed: [12, 13],
            removals: [{ kind: 'sheet on the ground', pieces: 1, triangles: 2 }],
            turned: [],
        });
    });

    it('keeps sheets above the ground, standing up, or touching the rest', () => {
        const sheets = [
            createSquare([1.1, 0.3, 0], [1.1, 0.3, 0.5], [1.6, 0.3, 0.5], [1.6, 0.3, 0]),
            createSquare([1.05, 0, 0], [1.05, 0.5, 0], [1.05, 0.5, 0.5], [1.05, 0, 0.5]),
            // From a point on the cube's bottom edge.
            createSquare([1, 0, 0.25], [1, 0, 0.75], [1.5, 0, 0.75], [1.5, 0, 0.25]),
        ];
        for (const sheet of sheets) {
            const { points, faces } = createModel([...cube, ...sheet]);
            expect(findFacesToRemove(points, faces).removed).toEqual([]);
        }
    });

    it('removes loose pieces and specks as the mesh report finds them', () => {
        const { points, faces } = createModel([
            ...cube,
            ...createTetrahedron([3, 0, 0], 0.3),
            ...createCube([0.5, 0.5, 1.2], 0.02),
        ]);
        const { removed, removals } = findFacesToRemove(points, faces);
        expect(removed).toEqual(Array.from({ length: 16 }, (_, i) => 12 + i));
        expect(removals).toEqual([
            { kind: 'loose piece', pieces: 1, triangles: 4 },
            { kind: 'speck', pieces: 1, triangles: 12 },
        ]);
    });

    it('turns the faces that the mesh report finds inside out', () => {
        const turned = cube.map((triangle, i) => (i === 5 ? turnOver(triangle) : triangle));
        const { points, faces } = createModel(turned);
        expect(findFacesToRemove(points, faces)).toMatchObject({ removed: [], turned: [5] });
    });
});

describe('isMeshyFiller', () => {
    it('finds magenta, strong or muted, and pink of its hue', () => {
        for (const color of [[1, 0, 1], FILLER, [0.35, 0.1, 0.3], [1, 0.5, 0.8]])
            expect(isMeshyFiller(color)).toBe(true);
    });

    it('leaves other colours, and magenta too dark or grey to tell', () => {
        const others = [RED, WHITE, GREEN, [0.4, 0.3, 0.2], [0.5, 0.2, 0.9], [0.2, 0.05, 0.2]];
        for (const color of [...others, [0.6, 0.5, 0.58]]) expect(isMeshyFiller(color)).toBe(false);
    });
});

describe('findPalette', () => {
    it('finds the heaviest colour first, then the one least like it, and averages around them', () => {
        const colors = [...RED, ...[0.72, 0.12, 0.08], ...WHITE, ...[0.68, 0.08, 0.12]];
        const palette = findPalette(colors, [1, 1, 2, 1], 2);
        expect(palette[0]).toEqual(WHITE);
        expect(palette[1]!.map((value) => value.toFixed(2))).toEqual(['0.70', '0.10', '0.10']);
        expect(findClosest(palette, [0.8, 0.2, 0.2])).toBe(1);
    });

    it('gives fewer colours when there are fewer different ones, and none for none', () => {
        expect(findPalette([...RED, ...RED, ...WHITE], [1, 1, 1], 8)).toEqual([RED, WHITE]);
        expect(findPalette([], [], 8)).toEqual([]);
    });
});

describe('fillFromNeighbours', () => {
    it('fills from the edge inward, by most neighbours and then the first colour', () => {
        // A row of faces, the middle three without a colour, and one alone with no neighbours.
        const colors = [1, -2, -2, -2, 0, -2];
        const neighbours = [[1], [0, 2], [1, 3], [2, 4], [3], []];
        expect(fillFromNeighbours(colors, neighbours)).toBe(4);
        // The middle one has one of each around it after the first round: the first colour wins.
        expect(colors).toEqual([1, 1, 0, 0, 0, 0]);
    });
});

describe('smoothLoneFaces', () => {
    it('gives a face alone in its colour the colour that two of its neighbours share', () => {
        const colors = [0, 1, 1, 2, 2, 3];
        const neighbours = [[1, 2, 3], [0], [0], [0, 4], [3, 5], [4]];
        expect(smoothLoneFaces(colors, neighbours)).toBe(1);
        // Face 0 had two of colour 1 around it. Faces 1, 2 and 5 have one neighbour each: they stay.
        expect(colors).toEqual([1, 1, 1, 2, 2, 3]);
    });
});

describe('planModelFix and colorFaces', () => {
    // Its sides at x = 0, x = 1 and y = 0 red, the others white, and a sheet beside it, green.
    const sheet = createSquare([1.1, 0, 0], [1.1, 0, 0.5], [1.6, 0, 0.5], [1.6, 0, 0]);
    const model = {
        ...createModel([...createCube([0, 0, 0]), ...sheet]),
        samples: paint([
            ...Array<Color>(6).fill(RED),
            ...Array<Color>(6).fill(WHITE),
            GREEN,
            GREEN,
        ]),
    };

    it('finds the palette in the faces that stay, leaving out the filler', () => {
        const filled = { ...model, samples: [...model.samples] };
        filled.samples.splice(0, 3 * 3, ...FILLER, ...FILLER, ...FILLER);
        const plan = planModelFix(filled, 4);
        expect(plan.removed).toEqual([12, 13]);
        expect(round(plan.palette)).toEqual([RED, WHITE]);
    });

    it('colours each face by most of its points, and filler faces by their neighbours', () => {
        const samples = paint([
            // Mostly filler: two of its three neighbours are red.
            FACE_SAMPLES.map((_, i) => (i < 4 ? FILLER : RED)),
            RED,
            // Four points of seven red.
            FACE_SAMPLES.map((_, i) => (i < 4 ? RED : WHITE)),
            ...Array<Color>(3).fill(RED),
            ...Array<Color>(6).fill(WHITE),
        ]);
        const { points, faces } = createModel(createCube([0, 0, 0]));
        expect(colorFaces({ points, faces, samples }, [RED, WHITE])).toEqual({
            colors: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1],
            filled: 1,
            smoothed: 0,
        });
    });
});
