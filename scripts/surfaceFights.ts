// Finds where two surfaces of a model lie in the same plane and show different colours. The graphics
// card can't tell which is in front, so they flicker as the camera moves. Such as a lid that ends
// exactly at the top of its box.

type Vector = [number, number, number];

/** A model's triangles: nine numbers to each for its corners, and three for its colour, from 0 to 1. */
export interface PaintedMesh {
    positions: ArrayLike<number>;
    colors: ArrayLike<number>;
    /** Which model each triangle is from, if several were put together. Then only those of different models are compared. */
    owners?: ArrayLike<number>;
}

export interface SurfaceFight {
    /** The middle of the largest place where the two overlap. */
    at: Vector;
    /** How much of them overlaps, in square metres. */
    area: number;
}

/** Closer than this, two surfaces flicker from where the game's camera is, in metres. */
export const TOO_CLOSE = 0.0015;
/** Smaller overlaps than this don't catch the eye, in square metres. */
const LEAST_AREA = 2e-4;
/** How different two colours are at least, over all three channels together. */
const LEAST_CONTRAST = 0.06;
/** How parallel two surfaces are, as the cosine between them. */
const PARALLEL = 0.9998;
/** The game looks down, so nobody sees what faces the ground: the least that a surface faces up. */
const LEAST_UP = -0.3;
/** Fights nearer to each other than this are one, in metres. */
const SAME_PLACE = 0.25;
/** The side of a cell of the grid that finds what is near, in metres. */
const CELL = 0.25;

interface Face {
    corners: [Vector, Vector, Vector];
    normal: Vector;
    color: Vector;
    owner: number | undefined;
}

const subtract = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const move = (a: Vector, along: Vector, by: number): Vector => [
    a[0] + along[0] * by,
    a[1] + along[1] * by,
    a[2] + along[2] * by,
];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector, b: Vector): Vector => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
const distance = (a: Vector, b: Vector) => Math.hypot(...subtract(a, b));

function readFaces({ positions, colors, owners }: PaintedMesh): Face[] {
    const faces: Face[] = [];
    const read = (from: ArrayLike<number>, start: number): Vector => [
        from[start] ?? 0,
        from[start + 1] ?? 0,
        from[start + 2] ?? 0,
    ];
    for (let face = 0; face * 9 < positions.length; face++) {
        const [a, b, c] = [0, 3, 6].map((corner) => read(positions, face * 9 + corner)) as [
            ...Face['corners'],
        ];
        const across = cross(subtract(b, a), subtract(c, a));
        const size = Math.hypot(...across);
        if (size < 1e-7) continue;
        const normal: Vector = [across[0] / size, across[1] / size, across[2] / size];
        faces.push({
            corners: [a, b, c],
            normal,
            color: read(colors, face * 3),
            owner: owners?.[face],
        });
    }
    return faces;
}

/** Which faces are in each cell of a grid. */
function createGrid(faces: readonly Face[]) {
    const cells = new Map<string, number[]>();
    faces.forEach(({ corners }, index) => {
        const [from, to] = [Math.min, Math.max].map((pick) =>
            [0, 1, 2].map((axis) =>
                Math.floor(
                    pick(...corners.map((corner) => corner[axis] ?? 0)) / CELL +
                        (pick === Math.min ? -0.01 : 0.01),
                ),
            ),
        ) as [Vector, Vector];
        for (let x = from[0]; x <= to[0]; x++)
            for (let y = from[1]; y <= to[1]; y++)
                for (let z = from[2]; z <= to[2]; z++) {
                    const key = `${x},${y},${z}`;
                    const cell = cells.get(key);
                    if (cell) cell.push(index);
                    else cells.set(key, [index]);
                }
    });
    return cells;
}

/** The part of a polygon where a measure isn't negative. */
const cut = (polygon: readonly Vector[], measure: (point: Vector) => number): Vector[] =>
    polygon.flatMap((point, index) => {
        const next = polygon[(index + 1) % polygon.length] ?? point;
        const [here, there] = [measure(point), measure(next)];
        const kept = here >= 0 ? [point] : [];
        if (here >= 0 === there >= 0) return kept;
        return [...kept, move(point, subtract(next, point), here / (here - there))];
    });

/**
 * The part of one face that lies over another and too close to it, as a polygon. Two that lean a little may be apart at
 * their corners and still cross in between.
 */
function clip({ corners }: Face, { corners: by, normal }: Face): Vector[] {
    let left: Vector[] = [...corners];
    for (let side = 0; side < 3; side++) {
        const [from, to] = [by[side], by[(side + 1) % 3]];
        if (!from || !to) return [];
        const inward = cross(normal, subtract(to, from));
        left = cut(left, (point) => dot(subtract(point, from), inward));
    }
    const gap = (point: Vector) => dot(subtract(point, by[0]), normal);
    return cut(
        cut(left, (point) => TOO_CLOSE - gap(point)),
        (point) => TOO_CLOSE + gap(point),
    );
}

function measure(polygon: readonly Vector[]): { area: number; middle: Vector } {
    const [first] = polygon;
    if (!first) return { area: 0, middle: [0, 0, 0] };
    let sum: Vector = [0, 0, 0];
    let middle: Vector = [0, 0, 0];
    polygon.forEach((point, index) => {
        const next = polygon[(index + 1) % polygon.length] ?? first;
        sum = move(sum, cross(subtract(point, first), subtract(next, first)), 0.5);
        middle = move(middle, point, 1 / polygon.length);
    });
    return { area: Math.hypot(...sum), middle };
}

/** How far a ray goes until it meets a face, or undefined if it misses. */
function castRay(from: Vector, along: Vector, { corners: [a, b, c] }: Face): number | undefined {
    const [ab, ac] = [subtract(b, a), subtract(c, a)];
    const p = cross(along, ac);
    const slope = dot(ab, p);
    if (Math.abs(slope) < 1e-9) return undefined;
    const off = subtract(from, a);
    const u = dot(off, p) / slope;
    const q = cross(off, ab);
    const v = dot(along, q) / slope;
    const far = dot(ac, q) / slope;
    return u >= 0 && v >= 0 && u + v <= 1 && far > 0 ? far : undefined;
}

/** Whether a point is inside something solid: the first face outward from it is seen from behind. */
function isBuried(faces: readonly Face[], point: Vector, along: Vector): boolean {
    let nearest = Infinity;
    let isBehind = false;
    for (const face of faces) {
        const far = castRay(point, along, face);
        if (far === undefined || far >= nearest) continue;
        nearest = far;
        isBehind = dot(face.normal, along) > 0;
    }
    return isBehind;
}

/** Where surfaces of a model flicker, the largest first. What nobody sees doesn't count. */
export function findSurfaceFights(mesh: PaintedMesh): SurfaceFight[] {
    const faces = readFaces(mesh);
    const seen = new Set<number>();
    const places: { at: Vector; area: number; largest: number }[] = [];
    const compare = (one: Face, other: Face) => {
        if (one.owner !== undefined && one.owner === other.owner) return;
        if (dot(one.normal, other.normal) < PARALLEL) return;
        const contrast = subtract(one.color, other.color).reduce(
            (sum, by) => sum + Math.abs(by),
            0,
        );
        if (contrast < LEAST_CONTRAST) return;
        const { area, middle } = measure(clip(one, other));
        if (area < LEAST_AREA) return;
        if (isBuried(faces, move(middle, one.normal, TOO_CLOSE * 2), one.normal)) return;
        const near = places.find(({ at }) => distance(at, middle) < SAME_PLACE);
        if (!near) places.push({ at: middle, area, largest: area });
        else {
            near.area += area;
            if (area > near.largest) [near.at, near.largest] = [middle, area];
        }
    };
    for (const cell of createGrid(faces).values())
        for (const [place, index] of cell.entries())
            for (const other of cell.slice(place + 1)) {
                const [one, two] = [faces[index], faces[other]];
                if (!one || !two || one.normal[1] < LEAST_UP) continue;
                const pair = index * faces.length + other;
                if (seen.has(pair)) continue;
                seen.add(pair);
                compare(one, two);
            }
    return places.map(({ at, area }) => ({ at, area })).sort((a, b) => b.area - a.area);
}
