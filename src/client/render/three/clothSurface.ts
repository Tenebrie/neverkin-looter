import * as THREE from 'three/webgpu';
import { ramp } from './loftShapes.ts';

// How a sheet of cloth looks, whose corners `cloth.ts` moves: round between them, in folds of which no two are alike, and
// smoothly lit. Only where its colour changes, such as at a trim, is there an edge.

/** Into how many strips every piece of a sheet is cut on its way around, for folds to have a form. */
export const STRIPS = 3;
/**
 * How many folds go all around someone, how deep they are at a hem, in metres, also in what rests on something right behind
 * it, and how much of that is outwards from the corners of a sheet that hangs freely.
 */
const FOLDS = { around: 11, deep: 0.1, held: 0.035, out: 0.3 };
/** How much of a fold is left where cloth lies on something. */
const LYING = 0.12;
/** How far a sheet may be round beyond its corners, in metres, which whatever lies over it has to know. */
const ROUND = 0.014;
/** How dark cloth is deep in a fold, and how light on top of one. */
const SHADE = { deep: 0.42, top: 1.12 };
/** How much lower a hem hangs on top of a fold than deep in one, as a share of how deep that is. */
const DIPS = 0.6;
/** Two pieces whose colours differ by less than this run into each other. */
const ALIKE = 0.05;

const scatter = (seed: number) => {
    const hash = Math.sin(seed * 91.7 + 13.1) * 43758.5453;
    return hash - Math.floor(hash);
};

/** From 0, on top of a fold, to 1, deep in one, at a place on a sheet: how far around it, and how far down, from 0 to 1. */
type FoldAt = (around: number, down: number) => number;

/** Folds between two angles, of uneven width and depth, which begin at different heights and don't fall quite straight. */
export function createFolds(from: number, to: number, seed: number, stiffness: number): FoldAt {
    // What is stiff has fewer of them.
    const wanted = (FOLDS.around * (to - from)) / (Math.PI * 2) / Math.sqrt(Math.max(1, stiffness));
    const count = Math.max(1, Math.round(wanted));
    const widths = Array.from({ length: count }, (_, index) => 0.55 + scatter(seed + index));
    const whole = widths.reduce((sum, one) => sum + one, 0);
    let reached = 0;
    const folds = widths.map((width, index) => {
        const start = reached / whole;
        reached += width;
        const own = seed + index * 3.7;
        return {
            start,
            wide: width / whole,
            deep: 0.45 + 0.55 * scatter(own + 1),
            begins: 0.25 * scatter(own + 2),
            leans: (scatter(own + 3) - 0.5) * 0.5,
        };
    });
    return (around, down) => {
        const share = (around - from) / (to - from);
        const at = share - Math.floor(share);
        const fold = folds.find(({ start, wide }) => at < start + wide) ?? folds.at(-1);
        if (!fold) return 0;
        const { start, wide, deep, begins, leans } = fold;
        const across = (at - start) / wide;
        // Deepest a little beside its middle, the more so further down. Its edges stay, so that neighbours meet.
        const deepest = 0.5 + leans * down;
        const part = across < deepest ? across / deepest : (1 - across) / (1 - deepest);
        // Round on top, and narrow where it is deep.
        return part ** 1.7 * deep * ramp(down, begins, 0.95);
    };
}

/** What a surface needs to know of a corner that moves. */
export interface SurfaceSpot {
    /** Where it is now. */
    readonly at: THREE.Vector3;
    readonly around: number;
    /** How far down the sheet it is, from 0 to 1. */
    readonly part: number;
    readonly isLying: boolean;
    /** How much a leg stretches it, or something over it presses it flat, from 0 to 1, where it has no folds left. */
    readonly taut: number;
}

export interface ClothSurfaceOptions {
    from: number;
    to: number;
    columns: number;
    rows: number;
    isClosed: boolean;
    stiffness: number;
    /** Whether it rests on something right behind it, where its folds have no room. */
    isHeld: boolean;
    /** From the top to the hem, in metres. Short cloth has no room for deep folds. */
    long: number;
    paint: (column: number, row: number, isInside: boolean) => THREE.Color;
}

export interface ClothSurface {
    geometry: THREE.BufferGeometry;
    /** How far out its folds reach at each of the corners, for whatever hangs over it. */
    outside: readonly THREE.Vector3[];
    /** Goes along with the corners, which are always the same list. */
    write(spots: readonly SurfaceSpot[]): void;
    /** Where the corner of a strip is that was drawn last. */
    readCorner: (strip: number, row: number, into: THREE.Vector3) => THREE.Vector3;
}

export function createClothSurface({
    from,
    to,
    columns,
    rows,
    isClosed,
    stiffness,
    isHeld,
    long,
    paint,
}: ClothSurfaceOptions): ClothSurface {
    const pieces = isClosed ? columns : columns - 1;
    const wide = isClosed ? columns * STRIPS : pieces * STRIPS + 1;
    const nodes = wide * rows;
    const getFold = createFolds(from, to, from * 7 + columns + long * 31, stiffness);
    const deepest =
        ((isHeld ? FOLDS.held : FOLDS.deep) * Math.min(1, long / 0.5)) /
        Math.sqrt(Math.max(1, stiffness));
    const outwards = isHeld ? 1 : FOLDS.out;
    const folded = new Float32Array(nodes);

    /** The four columns that a strip lies between, and how much of each there is in it, so that cloth is round. */
    const mixes = Array.from({ length: wide }, (_, strip) => {
        const column = Math.floor(strip / STRIPS);
        const t = strip / STRIPS - column;
        const weights = [
            (-t + 2 * t * t - t * t * t) / 2,
            (2 - 5 * t * t + 3 * t * t * t) / 2,
            (t + 4 * t * t - 3 * t * t * t) / 2,
            (-t * t + t * t * t) / 2,
        ] as const;
        const find = (index: number) =>
            isClosed ? (index + columns) % columns : Math.min(columns - 1, Math.max(0, index));
        return {
            columns: [-1, 0, 1, 2].map((off) => find(column + off)) as [
                number,
                number,
                number,
                number,
            ],
            weights,
        };
    });

    /** Each node of the grid that is drawn, and the normals of the corners that it lies between. */
    const place = new Float32Array(nodes * 3);
    const facing = new Float32Array(nodes * 3);
    const upright = new Float32Array(columns * rows * 3);

    /** Corners that are drawn: which node each is at, and on which side. A node has one for every colour around it. */
    const owners: number[] = [];
    const sides: number[] = [];
    const colors: number[] = [];
    const index: number[] = [];
    const isAlike = (a: THREE.Color, b: THREE.Color) =>
        Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < ALIKE;
    for (const isInside of [false, true]) {
        // Nobody sees the folds from inside, so whole pieces do there.
        const stride = isInside ? STRIPS : 1;
        const across = pieces * (STRIPS / stride);
        const painted = Array.from({ length: rows - 1 }, (_, row) =>
            Array.from({ length: pieces }, (_unused, column) =>
                paint(column, row, isInside).clone(),
            ),
        );
        const known = new Map<number, { color: THREE.Color; count: number; vertex: number }[]>();
        const findVertex = (node: number, color: THREE.Color) => {
            const here = known.get(node) ?? [];
            known.set(node, here);
            const same = here.find((one) => isAlike(one.color, color));
            if (same) {
                same.color.multiplyScalar(same.count).add(color);
                same.color.multiplyScalar(1 / ++same.count);
                return same.vertex;
            }
            const vertex = owners.length;
            here.push({ color: color.clone(), count: 1, vertex });
            owners.push(node);
            sides.push(isInside ? -1 : 1);
            return vertex;
        };
        for (let row = 0; row + 1 < rows; row++)
            for (let strip = 0; strip < across; strip++) {
                const left = strip * stride;
                const right = (left + stride) % (isClosed ? wide : Infinity);
                const color = painted[row]?.[Math.floor(left / STRIPS)];
                if (!color) continue;
                const [a, b, c, d] = [
                    [row, left],
                    [row, right],
                    [row + 1, left],
                    [row + 1, right],
                ].map(([down = 0, along = 0]) => findVertex(down * wide + along, color)) as [
                    number,
                    number,
                    number,
                    number,
                ];
                index.push(...(isInside ? [a, c, d, a, d, b] : [a, d, c, a, b, d]));
            }
        for (const all of known.values())
            for (const { color, vertex } of all) color.toArray(colors, vertex * 3);
    }
    const count = owners.length;
    const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    const color = new THREE.Float32BufferAttribute(colors, 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', normal);
    geometry.setAttribute('color', color);
    geometry.setIndex(index);

    for (let row = 0; row < rows; row++)
        for (let strip = 0; strip < wide; strip++) {
            const around = from + ((to - from) * strip) / (isClosed ? wide : wide - 1);
            folded[row * wide + strip] = getFold(around, row / (rows - 1));
        }
    for (let vertex = 0; vertex < count; vertex++) {
        const deep = folded[owners[vertex] ?? 0] ?? 0;
        const shade = SHADE.top + (SHADE.deep - SHADE.top) * deep;
        color.setXYZ(
            vertex,
            color.getX(vertex) * shade,
            color.getY(vertex) * shade,
            color.getZ(vertex) * shade,
        );
    }

    // Written out all over, as this runs for every corner in every frame, and whatever it made would be garbage.
    /** Which way cloth faces at each of `spots`, as smoothly as they lie. */
    const measureUpright = (spots: readonly SurfaceSpot[]) => {
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < columns; column++) {
                const before = isClosed
                    ? (column + columns - 1) % columns
                    : Math.max(0, column - 1);
                const after = isClosed ? (column + 1) % columns : Math.min(columns - 1, column + 1);
                const left = spots[row * columns + before]!.at;
                const right = spots[row * columns + after]!.at;
                const above = spots[Math.max(0, row - 1) * columns + column]!.at;
                const below = spots[Math.min(rows - 1, row + 1) * columns + column]!.at;
                const ax = right.x - left.x;
                const ay = right.y - left.y;
                const az = right.z - left.z;
                const bx = below.x - above.x;
                const by = below.y - above.y;
                const bz = below.z - above.z;
                const x = ay * bz - az * by;
                const y = az * bx - ax * bz;
                const z = ax * by - ay * bx;
                const far = Math.sqrt(x * x + y * y + z * z) || 1;
                const at = (row * columns + column) * 3;
                upright[at] = x / far;
                upright[at + 1] = y / far;
                upright[at + 2] = z / far;
            }
    };
    const placeNodes = (spots: readonly SurfaceSpot[]) => {
        for (let row = 0; row < rows; row++) {
            const first = row * columns;
            const hangs = row >= rows - 2 ? DIPS * deepest : 0;
            for (let strip = 0; strip < wide; strip++) {
                const { columns: near, weights } = mixes[strip]!;
                let x = 0;
                let y = 0;
                let z = 0;
                let outX = 0;
                let outY = 0;
                let outZ = 0;
                let flat = 0;
                for (let which = 0; which < 4; which++) {
                    const weight = weights[which]!;
                    if (weight === 0) continue;
                    const corner = first + near[which]!;
                    const { at, taut, isLying } = spots[corner]!;
                    x += at.x * weight;
                    y += at.y * weight;
                    z += at.z * weight;
                    outX += upright[corner * 3]! * weight;
                    outY += upright[corner * 3 + 1]! * weight;
                    outZ += upright[corner * 3 + 2]! * weight;
                    flat += (isLying ? 1 - LYING : taut) * weight;
                }
                const node = row * wide + strip;
                const deep = folded[node]!;
                const share = 1 - Math.min(1, Math.max(0, flat));
                const off = (outwards * (row / (rows - 1)) - deep) * deepest * share;
                place[node * 3] = x + outX * off;
                place[node * 3 + 1] = y + outY * off - hangs * (1 - deep) * share;
                place[node * 3 + 2] = z + outZ * off;
            }
        }
    };
    const measureFacing = () => {
        for (let row = 0; row < rows; row++)
            for (let strip = 0; strip < wide; strip++) {
                const before = isClosed ? (strip + wide - 1) % wide : Math.max(0, strip - 1);
                const after = isClosed ? (strip + 1) % wide : Math.min(wide - 1, strip + 1);
                const left = (row * wide + before) * 3;
                const right = (row * wide + after) * 3;
                const above = (Math.max(0, row - 1) * wide + strip) * 3;
                const below = (Math.min(rows - 1, row + 1) * wide + strip) * 3;
                const ax = place[right]! - place[left]!;
                const ay = place[right + 1]! - place[left + 1]!;
                const az = place[right + 2]! - place[left + 2]!;
                const bx = place[below]! - place[above]!;
                const by = place[below + 1]! - place[above + 1]!;
                const bz = place[below + 2]! - place[above + 2]!;
                const x = ay * bz - az * by;
                const y = az * bx - ax * bz;
                const z = ax * by - ay * bx;
                const far = Math.sqrt(x * x + y * y + z * z) || 1;
                const at = (row * wide + strip) * 3;
                facing[at] = x / far;
                facing[at + 1] = y / far;
                facing[at + 2] = z / far;
            }
    };
    const outside = Array.from({ length: columns * rows }, () => new THREE.Vector3());
    const measureOutside = (spots: readonly SurfaceSpot[]) => {
        for (let corner = 0; corner < outside.length; corner++) {
            const { at, taut, isLying, part } = spots[corner]!;
            const flat = isLying ? 1 - LYING : taut;
            const off = ROUND + outwards * part * deepest * (1 - flat);
            const top = outside[corner]!;
            top.x = at.x + upright[corner * 3]! * off;
            top.y = at.y + upright[corner * 3 + 1]! * off;
            top.z = at.z + upright[corner * 3 + 2]! * off;
        }
    };
    const [at, ways] = [position.array, normal.array];
    const owner = Uint16Array.from(owners);
    const side = Int8Array.from(sides);
    return {
        geometry,
        outside,
        write(spots) {
            measureUpright(spots);
            measureOutside(spots);
            placeNodes(spots);
            measureFacing();
            for (let vertex = 0; vertex < count; vertex++) {
                const from = owner[vertex]! * 3;
                const to = vertex * 3;
                const way = side[vertex]!;
                at[to] = place[from]!;
                at[to + 1] = place[from + 1]!;
                at[to + 2] = place[from + 2]!;
                ways[to] = facing[from]! * way;
                ways[to + 1] = facing[from + 1]! * way;
                ways[to + 2] = facing[from + 2]! * way;
            }
            position.needsUpdate = true;
            normal.needsUpdate = true;
        },
        readCorner: (strip, row, into) =>
            into.fromArray(place, (row * wide + (isClosed ? strip % wide : strip)) * 3),
    };
}
