// What `npm run models:fix` decides about a model between the two steps of
// scripts/modelFixWorker.py, which runs in Blender: which faces go and turn, the palette, and the
// colour of each face. Takes the model's triangles and the colours read from its texture, and
// knows nothing of files or Blender.
//
// planModelFix decides on the model as delivered, its meshes joined and its corners welded. Faces
// go when scripts/meshReport.ts calls their piece loose or a speck, and when their piece is a
// sheet lying flat on the ground apart from the rest, open and one-sided, such as the plank that
// Meshy laid next to a bollard. Faces turn when the report finds them inside out. The colours read
// at the points of FACE_SAMPLES of the faces that stay find a palette of a few, by k-means as the
// model sheet's "our way" does in scripts/modelSheetPage.mjs.
//
// colorFaces gives each face the colour of the palette that most of its points are closest to:
// the game's props are coloured per face. Points in Meshy's magenta filler count for nothing, and
// faces mostly in it, or alone in their colour, take their neighbours' colour.
import {
    inspectMesh,
    isLoose,
    LOOSE_SHARE,
    SPECK,
    type MeshPiece,
    type Vector,
} from './meshReport.ts';

/** sRGB, from 0 to 1. */
export type Color = [number, number, number];

/**
 * Where on a face its colour is read, as shares of its three corners: the middle, and towards each
 * corner and edge, but inside.
 */
export const FACE_SAMPLES: readonly Vector[] = [
    [1 / 3, 1 / 3, 1 / 3],
    ...(
        [
            [4, 1, 1],
            [1, 4, 1],
            [1, 1, 4],
            [2.5, 2.5, 1],
            [1, 2.5, 2.5],
            [2.5, 1, 2.5],
        ] as const
    ).map((weights) => weights.map((weight) => weight / 6) as Vector),
];

/** How many colours a fixed model keeps, as many as the model sheet's "our way". */
export const PALETTE = 8;

/** A sheet is flat when its faces, weighed by area, face the same way to at least this share. */
export const SHEET_FLATNESS = 0.9;
/** And when it is at most this thick across, as a share of its diagonal. */
export const SHEET_THICKNESS = 0.05;
/** It lies down when its faces point up or down to at least this share. */
export const SHEET_LEVEL = 0.9;
/** It is on the ground when its lowest point is this near the model's, as a share of the model's diagonal. */
export const SHEET_GROUND = 0.02;
/** It is apart from the rest when it is further than this from any other piece, as a share of the model. */
export const SHEET_APART = 1e-3;

/** A model as the worker wrote it after a step: its faces are triangles. */
export interface WorkedModel {
    /** Three numbers to a corner, with y up as in glTF. */
    points: number[];
    /** Three to a triangle: which of the points are its corners. */
    faces: number[];
    /** FACE_SAMPLES.length colours to a triangle, read from its texture, three numbers to a colour. */
    samples: number[];
}

/** Faces that go, of one kind, for the report. */
export interface Removal {
    kind: 'loose piece' | 'speck' | 'sheet on the ground';
    pieces: number;
    triangles: number;
}

/** What happens to a model as delivered. Faces are by their place in its list, in order. */
export interface ModelFixPlan {
    removed: number[];
    /** The faces that stay and are inside out, as the mesh report finds them. */
    turned: number[];
    removals: Removal[];
    palette: Color[];
}

/** The colours of a shaped model's faces. */
export interface FaceColors {
    /** For each face, its colour's place in the palette. */
    colors: number[];
    /** Faces mostly in Meshy's magenta, which took their neighbours' colour. */
    filled: number;
    /** Faces alone in their colour, which took their neighbours'. */
    smoothed: number;
}

/**
 * Meshy's filler, which it paints where it saw nothing, such as under a stall: magenta, from violet
 * to pink and from strong to muted. The stall's underside was about (0.50, 0.27, 0.45).
 */
export const FILLER = { hues: [285, 330], saturation: 0.3, brightness: 0.25 } as const;

/** Whether an sRGB colour is in Meshy's filler, by FILLER's hues and the least it is saturated and bright. */
export function isMeshyFiller([red, green, blue]: readonly number[]): boolean {
    const [r, g, b] = [red!, green!, blue!];
    const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
    if (max < FILLER.brightness || max - min < max * FILLER.saturation || g > min) return false;
    const hue = max === r ? 360 + (60 * (g - b)) / (max - min) : 240 + (60 * (r - g)) / (max - min);
    return hue >= FILLER.hues[0] && hue <= FILLER.hues[1];
}

const pointOf = (points: readonly number[], index: number): Vector => [
    points[index * 3]!,
    points[index * 3 + 1]!,
    points[index * 3 + 2]!,
];
const cornersOf = (faces: readonly number[], face: number) =>
    [faces[face * 3]!, faces[face * 3 + 1]!, faces[face * 3 + 2]!] as const;

/** A triangle's normal, as long as twice its area. */
function measureFace(points: readonly number[], faces: readonly number[], face: number): Vector {
    const [a, b, c] = cornersOf(faces, face).map((corner) => pointOf(points, corner));
    const [u, v] = [0, 1].map((i) => [0, 1, 2].map((axis) => [b, c][i]![axis]! - a![axis]!));
    return [
        u![1]! * v![2]! - u![2]! * v![1]!,
        u![2]! * v![0]! - u![0]! * v![2]!,
        u![0]! * v![1]! - u![1]! * v![0]!,
    ];
}
const length = (v: Vector) => Math.hypot(...v);

/** The groups of faces that share corners, each in the order of its faces. */
function findPieces(points: number, faces: readonly number[]): number[][] {
    const parent = Int32Array.from({ length: points }, (_, i) => i);
    const find = (i: number): number => {
        while (parent[i] !== i) {
            parent[i] = parent[parent[i]!]!;
            i = parent[i]!;
        }
        return i;
    };
    const join = (a: number, b: number) => {
        const [rootA, rootB] = [find(a), find(b)];
        if (rootA !== rootB) parent[Math.max(rootA, rootB)] = Math.min(rootA, rootB);
    };
    for (let face = 0; face < faces.length / 3; face++) {
        const [a, b, c] = cornersOf(faces, face);
        join(a, b);
        join(a, c);
    }
    const pieces = new Map<number, number[]>();
    for (let face = 0; face < faces.length / 3; face++) {
        const root = find(faces[face * 3]!);
        if (!pieces.has(root)) pieces.set(root, []);
        pieces.get(root)!.push(face);
    }
    return [...pieces.values()];
}

/** Whether a piece's faces are a flat sheet lying on the ground, by the SHEET_ numbers. */
function isSheetOnGround(
    points: readonly number[],
    faces: readonly number[],
    piece: readonly number[],
    { bottom, diagonal }: { bottom: number; diagonal: number },
) {
    const sum: Vector = [0, 0, 0];
    let area = 0;
    const corners = new Set<number>();
    for (const face of piece) {
        const normal = measureFace(points, faces, face);
        for (let axis = 0; axis < 3; axis++) sum[axis]! += normal[axis]!;
        area += length(normal);
        for (const corner of cornersOf(faces, face)) corners.add(corner);
    }
    const facing = length(sum);
    if (area === 0 || facing < area * SHEET_FLATNESS) return false;
    const up = sum.map((value) => value / facing) as Vector;
    if (Math.abs(up[1]) < SHEET_LEVEL) return false;
    let [low, high, lowest] = [Infinity, -Infinity, Infinity];
    const min: Vector = [Infinity, Infinity, Infinity];
    const max: Vector = [-Infinity, -Infinity, -Infinity];
    for (const corner of corners) {
        const point = pointOf(points, corner);
        const across = point[0] * up[0] + point[1] * up[1] + point[2] * up[2];
        [low, high, lowest] = [
            Math.min(low, across),
            Math.max(high, across),
            Math.min(lowest, point[1]),
        ];
        for (let axis = 0; axis < 3; axis++) {
            min[axis] = Math.min(min[axis]!, point[axis]!);
            max[axis] = Math.max(max[axis]!, point[axis]!);
        }
    }
    const size = length([max[0] - min[0], max[1] - min[1], max[2] - min[2]]);
    return high - low <= size * SHEET_THICKNESS && lowest - bottom <= diagonal * SHEET_GROUND;
}

/**
 * The faces that go: those of loose pieces and specks, as the mesh report finds them, and of
 * sheets lying flat on the ground apart from the rest. A sheet's gap is the report's, for the
 * piece with the same triangles and middle.
 */
export function findFacesToRemove(
    points: readonly number[],
    faces: readonly number[],
): { removed: number[]; removals: Removal[]; turned: number[] } {
    const triangles = faces.length / 3;
    const positions: number[] = [];
    for (const corner of faces) positions.push(...pointOf(points, corner));
    const { report, marks } = inspectMesh(positions);
    const removed = new Set(marks.looseFaces);
    const removals: Removal[] = [];
    const add = (kind: Removal['kind'], pieces: readonly { triangles: number }[]) => {
        if (pieces.length === 0) return;
        const sum = pieces.reduce((total, piece) => total + piece.triangles, 0);
        removals.push({ kind, pieces: pieces.length, triangles: sum });
    };
    const loose = report.pieces.filter((piece) => isLoose(piece, triangles));
    add(
        'loose piece',
        loose.filter((piece) => piece.size >= SPECK),
    );
    add(
        'speck',
        loose.filter((piece) => piece.size < SPECK),
    );

    const diagonal = length(report.box.size);
    const sheets: number[][] = [];
    for (const piece of findPieces(points.length / 3, faces)) {
        if (piece.some((face) => removed.has(face)) || piece.length > triangles * LOOSE_SHARE)
            continue;
        const found = findReportPiece(report.pieces, points, faces, piece, diagonal);
        if (!found || found.isClosed || found.gap <= SHEET_APART) continue;
        if (!isSheetOnGround(points, faces, piece, { bottom: report.box.min[1], diagonal }))
            continue;
        sheets.push(piece);
        for (const face of piece) removed.add(face);
    }
    add(
        'sheet on the ground',
        sheets.map((sheet) => ({ triangles: sheet.length })),
    );
    return {
        removed: [...removed].sort((a, b) => a - b),
        removals,
        turned: marks.insideOutFaces.filter((face) => !removed.has(face)).sort((a, b) => a - b),
    };
}

/** The report's piece that has the same triangles as these faces, and the same middle. */
function findReportPiece(
    pieces: readonly MeshPiece[],
    points: readonly number[],
    faces: readonly number[],
    piece: readonly number[],
    diagonal: number,
) {
    const min: Vector = [Infinity, Infinity, Infinity];
    const max: Vector = [-Infinity, -Infinity, -Infinity];
    for (const face of piece)
        for (const corner of cornersOf(faces, face)) {
            const point = pointOf(points, corner);
            for (let axis = 0; axis < 3; axis++) {
                min[axis] = Math.min(min[axis]!, point[axis]!);
                max[axis] = Math.max(max[axis]!, point[axis]!);
            }
        }
    const middle = [0, 1, 2].map((axis) => (min[axis]! + max[axis]!) / 2);
    return pieces.find(
        (found) =>
            found.triangles === piece.length &&
            found.center.every((value, axis) => Math.abs(value - middle[axis]!) <= diagonal * 1e-6),
    );
}

/** Which colour of the palette is most like this one. */
export function findClosest(palette: readonly Color[], [r, g, b]: readonly number[]): number {
    let best = 0;
    let bestDistance = Infinity;
    for (const [i, [pr, pg, pb]] of palette.entries()) {
        const distance = (r! - pr) ** 2 + (g! - pg) ** 2 + (b! - pb) ** 2;
        if (distance < bestDistance) [best, bestDistance] = [i, distance];
    }
    return best;
}

/**
 * A few colours that stand for all the given ones, three numbers to a colour, found by k-means
 * weighted by area. Starts from the heaviest colour and then those least like any colour so far,
 * so the same model always gets the same palette. As findPalette in scripts/modelSheetPage.mjs,
 * which takes its colours in linear light.
 */
export function findPalette(
    colors: readonly number[],
    weights: readonly number[],
    size: number,
): Color[] {
    const count = weights.length;
    if (count === 0) return [];
    const colorOf = (i: number): Color => [colors[i * 3]!, colors[i * 3 + 1]!, colors[i * 3 + 2]!];
    const distance = (i: number, [r, g, b]: Color) =>
        (colors[i * 3]! - r) ** 2 + (colors[i * 3 + 1]! - g) ** 2 + (colors[i * 3 + 2]! - b) ** 2;
    let heaviest = 0;
    for (let i = 1; i < count; i++) if (weights[i]! > weights[heaviest]!) heaviest = i;
    const palette = [colorOf(heaviest)];
    const closest = new Float64Array(count).fill(Infinity);
    while (palette.length < Math.min(size, count)) {
        let far = 0;
        for (let i = 0; i < count; i++) {
            closest[i] = Math.min(closest[i]!, distance(i, palette.at(-1)!));
            if (closest[i]! * weights[i]! > closest[far]! * weights[far]!) far = i;
        }
        // Fewer different colours than the palette has room for.
        if (closest[far] === 0) break;
        palette.push(colorOf(far));
    }
    const owner = new Uint8Array(count);
    for (let round = 0; round < 12; round++) {
        for (let i = 0; i < count; i++) owner[i] = findClosest(palette, colorOf(i));
        const sums = palette.map(() => [0, 0, 0, 0]);
        for (let i = 0; i < count; i++) {
            const sum = sums[owner[i]!]!;
            for (let channel = 0; channel < 3; channel++)
                sum[channel]! += colors[i * 3 + channel]! * weights[i]!;
            sum[3]! += weights[i]!;
        }
        for (const [i, sum] of sums.entries())
            if (sum[3]! > 0) palette[i] = sum.slice(0, 3).map((value) => value / sum[3]!) as Color;
    }
    return palette;
}

/** For each face, the faces that share an edge with it. */
function findNeighbours(faces: readonly number[]) {
    const triangles = faces.length / 3;
    const along = new Map<string, number[]>();
    for (let face = 0; face < triangles; face++) {
        const corners = cornersOf(faces, face);
        for (let i = 0; i < 3; i++) {
            const [a, b] = [corners[i]!, corners[(i + 1) % 3]!];
            const key = `${Math.min(a, b)},${Math.max(a, b)}`;
            if (!along.has(key)) along.set(key, []);
            along.get(key)!.push(face);
        }
    }
    const neighbours = Array.from({ length: triangles }, (): number[] => []);
    for (const shared of along.values())
        for (const face of shared)
            for (const other of shared) if (other !== face) neighbours[face]!.push(other);
    return neighbours;
}

/**
 * Faces without a colour (-2) take the colour most of their coloured neighbours have, the first in
 * the palette on a tie, all at once, again and again until none is left that has such neighbours.
 * Those that never reach a coloured face take the palette's first colour, its heaviest. Gives how
 * many faces were filled.
 */
export function fillFromNeighbours(colors: number[], neighbours: readonly number[][]): number {
    const waiting = new Set(colors.flatMap((color, face) => (color === -2 ? [face] : [])));
    const filled = waiting.size;
    for (let isGrowing = true; isGrowing;) {
        const found = new Map<number, number>();
        for (const face of waiting) {
            const votes = new Map<number, number>();
            for (const other of neighbours[face]!)
                if (colors[other]! >= 0)
                    votes.set(colors[other]!, (votes.get(colors[other]!) ?? 0) + 1);
            let best = -1;
            for (const [color, count] of votes)
                if (
                    best < 0 ||
                    count > votes.get(best)! ||
                    (count === votes.get(best) && color < best)
                )
                    best = color;
            if (best >= 0) found.set(face, best);
        }
        for (const [face, color] of found) {
            colors[face] = color;
            waiting.delete(face);
        }
        isGrowing = found.size > 0;
    }
    for (const face of waiting) colors[face] = 0;
    return filled;
}

/**
 * Faces that none of their neighbours shares a colour with take the colour that at least two of
 * them have, all at once: specks of colour, which would keep corners in place while simplifying
 * and make borders jagged. Gives how many faces changed.
 */
export function smoothLoneFaces(colors: number[], neighbours: readonly number[][]): number {
    const changes = new Map<number, number>();
    for (const [face, color] of colors.entries()) {
        const around = neighbours[face]!.map((other) => colors[other]!);
        if (color < 0 || around.includes(color)) continue;
        const most = around.find(
            (other) => other >= 0 && around.filter((value) => value === other).length >= 2,
        );
        if (most !== undefined) changes.set(face, most);
    }
    for (const [face, color] of changes) colors[face] = color;
    return changes.size;
}

/** The colour of a model's face at each of its points, as sRGB. */
const readSamples = ({ samples }: WorkedModel, face: number) =>
    FACE_SAMPLES.map((_, sample) => {
        const at = (face * FACE_SAMPLES.length + sample) * 3;
        return [samples[at]!, samples[at + 1]!, samples[at + 2]!];
    });

/** Plans the fix of a model as delivered: which faces go, which turn, and the palette. */
export function planModelFix(model: WorkedModel, size = PALETTE): ModelFixPlan {
    const { points, faces } = model;
    const { removed, removals, turned } = findFacesToRemove(points, faces);
    const goes = new Set(removed);
    const colors: number[] = [];
    const weights: number[] = [];
    for (let face = 0; face < faces.length / 3; face++) {
        if (goes.has(face)) continue;
        const share = length(measureFace(points, faces, face)) / 2 / FACE_SAMPLES.length;
        for (const color of readSamples(model, face)) {
            if (isMeshyFiller(color)) continue;
            colors.push(...color);
            weights.push(share);
        }
    }
    const palette = findPalette(colors, weights, size);
    if (palette.length === 0) throw new Error('Nothing is left of the model to colour');
    return { removed, turned, removals, palette };
}

/**
 * Each face's colour: the one of the palette that most of its points are closest to, leaving out
 * Meshy's filler. Faces mostly in the filler, and then faces alone in their colour, take their
 * neighbours'.
 */
export function colorFaces(model: WorkedModel, palette: readonly Color[]): FaceColors {
    const colors = Array.from({ length: model.faces.length / 3 }, (_, face) => {
        const found = readSamples(model, face).filter((color) => !isMeshyFiller(color));
        if (found.length * 2 < FACE_SAMPLES.length) return -2;
        const votes = new Array<number>(palette.length).fill(0);
        let best = -1;
        for (const color of found) {
            const closest = findClosest(palette, color);
            votes[closest]!++;
            // On a tie, the colour that got there first.
            if (best < 0 || votes[closest]! > votes[best]!) best = closest;
        }
        return best;
    });
    const neighbours = findNeighbours(model.faces);
    const filled = fillFromNeighbours(colors, neighbours);
    const smoothed = smoothLoneFaces(colors, neighbours);
    return { colors, filled, smoothed };
}
