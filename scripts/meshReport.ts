// The numbers of `npm run models:sheet`: what is wrong with a model's mesh, of the kinds that
// generated models (Meshy) get wrong. Takes the model's triangles as a list of corners, nine
// numbers to a triangle, in the model's own units, and knows nothing of files or browsers.
//
// Corners in the same place count as one, because GLB files split a corner wherever the texture
// has a seam. Pieces are the groups of triangles that share corners. Whether a face is turned
// inside out is told by its neighbours: two faces that share an edge should go round it in
// opposite directions. Of the two ways round that a sheet of such faces can go, outward is the one
// that gives it a positive volume. When a sheet is too flat to tell, the way most of its faces go
// counts as outward.

export type Vector = [number, number, number];

export interface Box {
    min: Vector;
    max: Vector;
    size: Vector;
}

export interface MeshPiece {
    triangles: number;
    /** The diagonal of the piece's box, as a share of the whole model's. */
    size: number;
    /**
     * How near it comes to any other piece, as a share of the model's diagonal, or 0 when it is the
     * only piece. Measured from corners to faces, both ways, which misses where two edges cross
     * close by without a corner near: two rods crossing in an X seem further apart than they are.
     */
    gap: number;
    /** Whether every edge of the piece is shared by exactly two of its faces. */
    isClosed: boolean;
    /** Edges of the piece with only one face. */
    openEdges: number;
    /** The middle of its box. */
    center: Vector;
}

export interface MeshReport {
    triangles: number;
    /** Corners after those in the same place are counted once. */
    corners: number;
    box: Box;
    /** Whether the model's lowest point is at y = 0, give or take a thousandth of its size. */
    isOnGround: boolean;
    /** The largest first. */
    pieces: MeshPiece[];
    /** Edges with only one face: the rims of holes. */
    openEdges: number;
    /** Edges shared by more than two faces. */
    nonManifoldEdges: number;
    /** Faces that go round the other way than the outward faces next to them. */
    insideOutFaces: number;
    /** Triangles without area, or with two corners in the same place. */
    degenerate: number;
    /** Triangles sharper than about 1.5° at a corner, or as flat, but not degenerate. */
    slivers: number;
}

/** Where the problems are, to mark them in pictures. */
export interface MeshMarks {
    /** The triangles of loose pieces and specks, by their place in the list. */
    looseFaces: number[];
    /** The triangles that are inside out, by their place in the list. */
    insideOutFaces: number[];
    /** Open and non-manifold edges, six numbers to an edge: its two ends. */
    openEdges: number[];
    nonManifoldEdges: number[];
}

/** A piece is apart from the rest when it is further than this from any other, as a share of the model. */
export const APART = 0.05;
/** A piece is a speck when it is smaller than this share of the model. */
export const SPECK = 0.03;
/** A piece apart from the rest is loose when it has at most this share of the model's triangles. */
export const LOOSE_SHARE = 0.25;
/** Below this, a triangle is a sliver: 1 is an equal-sided one, and a thin one is about √3 × its angle. */
export const SLIVER_QUALITY = 0.05;
/** Slivers are worth a mention above this share of the triangles. */
export const MANY_SLIVERS = 0.02;

const subtract = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vector, b: Vector): Vector => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a: Vector) => Math.sqrt(dot(a, a));
const middleOf = ({ min, max }: Box): Vector => [
    (min[0] + max[0]) / 2,
    (min[1] + max[1]) / 2,
    (min[2] + max[2]) / 2,
];

const createBox = (): Box => ({
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
    size: [0, 0, 0],
});
function growBox({ min, max, size }: Box, [x, y, z]: Vector) {
    [min[0], min[1], min[2]] = [Math.min(min[0], x), Math.min(min[1], y), Math.min(min[2], z)];
    [max[0], max[1], max[2]] = [Math.max(max[0], x), Math.max(max[1], y), Math.max(max[2], z)];
    [size[0], size[1], size[2]] = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
}
/** How far apart two boxes are, or 0 when they overlap. */
const measureBoxGap = (a: Box, b: Box) =>
    length(
        [0, 1, 2].map((axis) =>
            Math.max(0, a.min[axis]! - b.max[axis]!, b.min[axis]! - a.max[axis]!),
        ) as Vector,
    );

/** A model's triangles, with the corners in the same place made one. */
interface Mesh {
    points: Vector[];
    /** Three to a triangle: which of the points are its corners. */
    corners: Int32Array;
    triangles: number;
}

function weldCorners(positions: ArrayLike<number>, triangles: number, tolerance: number): Mesh {
    const points: Vector[] = [];
    const corners = new Int32Array(triangles * 3);
    const known = new Map<string, number>();
    for (let corner = 0; corner < corners.length; corner++) {
        const point: Vector = [
            positions[corner * 3]!,
            positions[corner * 3 + 1]!,
            positions[corner * 3 + 2]!,
        ];
        const key = point.map((value) => Math.round(value / tolerance)).join(',');
        let index = known.get(key);
        if (index === undefined) {
            index = points.length;
            known.set(key, index);
            points.push(point);
        }
        corners[corner] = index;
    }
    return { points, corners, triangles };
}

const cornersOf = ({ corners }: Mesh, face: number): Vector => [
    corners[face * 3]!,
    corners[face * 3 + 1]!,
    corners[face * 3 + 2]!,
];

/** Which triangles have no area, and how many are slivers. */
function measureShapes(mesh: Mesh, tolerance: number) {
    const isDegenerate = new Uint8Array(mesh.triangles);
    let slivers = 0;
    for (let face = 0; face < mesh.triangles; face++) {
        const [a, b, c] = cornersOf(mesh, face);
        const [pa, pb, pc] = [mesh.points[a]!, mesh.points[b]!, mesh.points[c]!];
        const [ab, bc, ca] = [subtract(pb, pa), subtract(pc, pb), subtract(pa, pc)];
        const area = length(cross(ab, bc)) / 2;
        if (a === b || b === c || c === a || area <= tolerance ** 2) isDegenerate[face] = 1;
        else if (
            (4 * Math.sqrt(3) * area) / (dot(ab, ab) + dot(bc, bc) + dot(ca, ca)) <
            SLIVER_QUALITY
        )
            slivers++;
    }
    return { isDegenerate, slivers };
}

/** For each triangle, the piece it belongs to: pieces are numbered in the order they first appear. */
function findPieces(mesh: Mesh) {
    const parent = Int32Array.from({ length: mesh.points.length }, (_, i) => i);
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
    for (let face = 0; face < mesh.triangles; face++) {
        const [a, b, c] = cornersOf(mesh, face);
        join(a, b);
        join(a, c);
    }
    const numbers = new Map<number, number>();
    const pieceOf = new Int32Array(mesh.triangles);
    for (let face = 0; face < mesh.triangles; face++) {
        const root = find(cornersOf(mesh, face)[0]);
        if (!numbers.has(root)) numbers.set(root, numbers.size);
        pieceOf[face] = numbers.get(root)!;
    }
    return { pieceOf, count: numbers.size };
}

/** The edges between corners, each with the triangles along it and whether they go from low to high. */
function findEdges(mesh: Mesh, isDegenerate: Uint8Array) {
    const edges = new Map<number, { ends: [number, number]; faces: number[]; isUp: boolean[] }>();
    for (let face = 0; face < mesh.triangles; face++) {
        if (isDegenerate[face]) continue;
        const corners = cornersOf(mesh, face);
        for (let i = 0; i < 3; i++) {
            const [from, to] = [corners[i]!, corners[(i + 1) % 3]!];
            const ends: [number, number] = [Math.min(from, to), Math.max(from, to)];
            const key = ends[0] * mesh.points.length + ends[1];
            let edge = edges.get(key);
            if (!edge) edges.set(key, (edge = { ends, faces: [], isUp: [] }));
            edge.faces.push(face);
            edge.isUp.push(from < to);
        }
    }
    return [...edges.values()];
}

/**
 * The faces of a sheet that go round against its outward way, given which way each goes compared
 * with its first face. Its volume, taken around its middle, says which way is outward, unless it
 * is too flat to tell: then most of its faces do.
 */
function findInsideOut(mesh: Mesh, sheet: number[], turn: Int8Array) {
    const box = createBox();
    for (const face of sheet)
        for (const corner of cornersOf(mesh, face)) growBox(box, mesh.points[corner]!);
    const middle = middleOf(box);
    let volume = 0;
    const turned = sheet.filter((face) => turn[face]! < 0);
    for (const face of sheet) {
        const [a, b, c] = cornersOf(mesh, face).map((corner) =>
            subtract(mesh.points[corner]!, middle),
        ) as [Vector, Vector, Vector];
        volume += (turn[face]! * dot(a, cross(b, c))) / 6;
    }
    const isFlat = Math.abs(volume) <= 1e-3 * length(box.size) ** 3;
    const isFirstOutward = isFlat ? turned.length * 2 <= sheet.length : volume > 0;
    return isFirstOutward ? turned : sheet.filter((face) => turn[face]! > 0);
}

/** How far a point is from the nearest point of a triangle, as in Ericson's Real-Time Collision Detection. */
function measureToTriangle(point: Vector, [a, b, c]: Vector[]): number {
    const [ab, ac, ap] = [subtract(b!, a!), subtract(c!, a!), subtract(point, a!)];
    const distanceTo = (on: Vector) => length(subtract(point, on));
    const along = (from: Vector, edge: Vector, share: number): Vector => [
        from[0] + edge[0] * share,
        from[1] + edge[1] * share,
        from[2] + edge[2] * share,
    ];
    const [d1, d2] = [dot(ab, ap), dot(ac, ap)];
    if (d1 <= 0 && d2 <= 0) return distanceTo(a!);
    const bp = subtract(point, b!);
    const [d3, d4] = [dot(ab, bp), dot(ac, bp)];
    if (d3 >= 0 && d4 <= d3) return distanceTo(b!);
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return distanceTo(along(a!, ab, d1 / (d1 - d3)));
    const cp = subtract(point, c!);
    const [d5, d6] = [dot(ab, cp), dot(ac, cp)];
    if (d6 >= 0 && d5 <= d6) return distanceTo(c!);
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return distanceTo(along(a!, ac, d2 / (d2 - d6)));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0)
        return distanceTo(along(b!, subtract(c!, b!), (d4 - d3) / (d4 - d3 + (d5 - d6))));
    const scale = 1 / (va + vb + vc);
    return distanceTo(along(along(a!, ab, vb * scale), ac, vc * scale));
}

/** A piece's corners, its triangles' corners, and its box. */
interface PieceShape {
    points: Vector[];
    triangles: Vector[][];
    box: Box;
}

/**
 * How near each piece comes to another: from its corners to their faces, and from their corners
 * to its faces. Pieces whose boxes are further apart than the nearest so far are passed over.
 */
function measureGaps(shapes: PieceShape[]) {
    const measure = (points: Vector[], triangles: Vector[][], best: number) => {
        for (const point of points)
            for (const triangle of triangles)
                best = Math.min(best, measureToTriangle(point, triangle));
        return best;
    };
    return shapes.map((own, piece) => {
        const others = shapes
            .map((shape, other) => ({ shape, other, apart: measureBoxGap(own.box, shape.box) }))
            .filter(({ other }) => other !== piece)
            .sort((a, b) => a.apart - b.apart);
        let best = Infinity;
        for (const { shape, apart } of others) {
            if (apart >= best) break;
            best = measure(own.points, shape.triangles, best);
            best = measure(shape.points, own.triangles, best);
        }
        return best;
    });
}

/** A piece apart from the rest, and with few of the model's triangles, or a speck. */
export const isLoose = (piece: MeshPiece, triangles: number) =>
    (piece.gap > APART && piece.triangles <= triangles * LOOSE_SHARE) || piece.size < SPECK;

/** Inspects a model's triangles, nine numbers to a triangle, for the report and its marks. */
export function inspectMesh(positions: ArrayLike<number>): {
    report: MeshReport;
    marks: MeshMarks;
} {
    const triangles = Math.floor(positions.length / 9);
    const box = createBox();
    for (let corner = 0; corner < triangles * 3; corner++)
        growBox(box, [
            positions[corner * 3]!,
            positions[corner * 3 + 1]!,
            positions[corner * 3 + 2]!,
        ]);
    if (triangles === 0) Object.assign(box, { min: [0, 0, 0], max: [0, 0, 0] });
    const diagonal = length(box.size) || 1;
    const mesh = weldCorners(positions, triangles, diagonal * 1e-5);
    const { isDegenerate, slivers } = measureShapes(mesh, diagonal * 1e-6);
    const pieces = findPieces(mesh);

    const marks: MeshMarks = {
        looseFaces: [],
        insideOutFaces: [],
        openEdges: [],
        nonManifoldEdges: [],
    };
    const isClosed = new Array<boolean>(pieces.count).fill(true);
    const openEdgesOf = new Array<number>(pieces.count).fill(0);
    let [openEdges, nonManifoldEdges] = [0, 0];
    const neighbours = Array.from(
        { length: triangles },
        (): { face: number; isSameWay: boolean }[] => [],
    );
    for (const { ends, faces, isUp } of findEdges(mesh, isDegenerate)) {
        const segment = ends.flatMap((end) => mesh.points[end]!);
        const [first, second] = faces as [number, ...number[]];
        if (second === undefined || faces.length > 2) {
            isClosed[pieces.pieceOf[first]!] = false;
            if (second === undefined) {
                openEdges++;
                openEdgesOf[pieces.pieceOf[first]!]!++;
            } else {
                nonManifoldEdges++;
            }
            (second === undefined ? marks.openEdges : marks.nonManifoldEdges).push(...segment);
            continue;
        }
        // Two faces that go along their shared edge the same way face opposite ways.
        const isSameWay = isUp[0] === isUp[1];
        neighbours[first]!.push({ face: second, isSameWay });
        neighbours[second]!.push({ face: first, isSameWay });
    }

    // Sheets: faces that reach each other over edges of two faces. Each face's turn says whether it
    // goes round the same way as the sheet's first face.
    const turn = new Int8Array(triangles);
    for (let start = 0; start < triangles; start++) {
        if (turn[start] !== 0 || isDegenerate[start]) continue;
        const sheet = [start];
        turn[start] = 1;
        for (let next = 0; next < sheet.length; next++) {
            const face = sheet[next]!;
            for (const { face: other, isSameWay } of neighbours[face]!) {
                if (turn[other] !== 0) continue;
                turn[other] = isSameWay ? -turn[face]! : turn[face]!;
                sheet.push(other);
            }
        }
        marks.insideOutFaces.push(...findInsideOut(mesh, sheet, turn));
    }

    const shapes = Array.from({ length: pieces.count }, (): PieceShape => ({
        points: [],
        triangles: [],
        box: createBox(),
    }));
    const pieceOfPoint = new Int32Array(mesh.points.length);
    for (let face = 0; face < triangles; face++) {
        const piece = pieces.pieceOf[face]!;
        const corners = cornersOf(mesh, face);
        shapes[piece]!.triangles.push(corners.map((corner) => mesh.points[corner]!));
        for (const corner of corners) pieceOfPoint[corner] = piece;
    }
    for (const [index, point] of mesh.points.entries()) {
        const shape = shapes[pieceOfPoint[index]!]!;
        growBox(shape.box, point);
        shape.points.push(point);
    }
    const gaps = measureGaps(shapes);
    const found = shapes.map(({ triangles: pieceTriangles, box: pieceBox }, piece): MeshPiece => ({
        triangles: pieceTriangles.length,
        size: length(pieceBox.size) / diagonal,
        gap: pieces.count > 1 ? gaps[piece]! / diagonal : 0,
        isClosed: isClosed[piece]!,
        openEdges: openEdgesOf[piece]!,
        center: middleOf(pieceBox),
    }));
    for (let face = 0; face < triangles; face++)
        if (isLoose(found[pieces.pieceOf[face]!]!, triangles)) marks.looseFaces.push(face);

    const report: MeshReport = {
        triangles,
        corners: mesh.points.length,
        box,
        isOnGround: triangles > 0 && Math.abs(box.min[1]) <= diagonal * 1e-3,
        pieces: found.sort((a, b) => b.triangles - a.triangles || b.size - a.size),
        openEdges,
        nonManifoldEdges,
        insideOutFaces: marks.insideOutFaces.length,
        degenerate: isDegenerate.reduce((sum, value) => sum + value, 0),
        slivers,
    };
    return { report, marks };
}

const percent = (share: number) =>
    share > 0 && share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`;
const count = (amount: number, one: string, many = `${one}s`) =>
    `${amount.toLocaleString('en')} ${amount === 1 ? one : many}`;

const describePiece = (piece: MeshPiece) =>
    `${count(piece.triangles, 'triangle')}, ${percent(piece.size)} of the size`;

/** What looks wrong with a model, each in a few words, or nothing. */
export function listMeshProblems(report: MeshReport): string[] {
    const problems: string[] = [];
    const loose = report.pieces.filter(
        (piece) => piece.size >= SPECK && isLoose(piece, report.triangles),
    );
    const [largest] = loose;
    if (largest) {
        const where = `${percent(largest.gap)} away from the rest`;
        problems.push(
            loose.length === 1
                ? `a loose piece of ${describePiece(largest)}, ${where}`
                : `${loose.length} loose pieces, the largest of ${describePiece(largest)}, ${where}`,
        );
    }
    const specks = report.pieces.filter((piece) => piece.size < SPECK);
    if (specks.length > 0) {
        const inSpecks = specks.reduce((sum, piece) => sum + piece.triangles, 0);
        problems.push(
            `${count(specks.length, 'speck')} under ${percent(SPECK)} of the size (${count(inSpecks, 'triangle')})`,
        );
    }
    const open = report.pieces
        .filter((piece) => piece.openEdges > 0)
        .sort((a, b) => b.openEdges - a.openEdges);
    const [mostOpen] = open;
    if (mostOpen) {
        const most = `${mostOpen.openEdges.toLocaleString('en')} in a piece of ${describePiece(mostOpen)}`;
        problems.push(
            `${count(report.openEdges, 'open edge')} in ${count(open.length, 'piece')}${open.length > 1 ? `, ${most}` : `: ${describePiece(mostOpen)}`}`,
        );
    }
    if (report.nonManifoldEdges > 0)
        problems.push(`${count(report.nonManifoldEdges, 'edge')} shared by more than two faces`);
    if (report.insideOutFaces > 0)
        problems.push(`${count(report.insideOutFaces, 'face')} inside out`);
    if (report.degenerate > 0) problems.push(count(report.degenerate, 'degenerate triangle'));
    if (report.slivers > report.triangles * MANY_SLIVERS)
        problems.push(`${percent(report.slivers / report.triangles)} of the triangles are slivers`);
    if (!report.isOnGround)
        problems.push(`its bottom is at y = ${report.box.min[1].toPrecision(3)}, not 0`);
    return problems;
}

/** The report in a few lines for the terminal, ending in the verdict. */
export function describeMeshReport(name: string, report: MeshReport): string[] {
    const size = report.box.size.map((value) => value.toPrecision(3)).join(' × ');
    const shown = 6;
    const pieces = report.pieces.slice(0, shown).map((piece) => {
        const notes = [`${percent(piece.size)} size`];
        if (piece.gap > APART) notes.push(`${percent(piece.gap)} away`);
        if (piece.openEdges > 0) notes.push(`${piece.openEdges.toLocaleString('en')} open edges`);
        else if (piece.isClosed) notes.push('closed');
        return `${piece.triangles.toLocaleString('en')} (${notes.join(', ')})`;
    });
    if (report.pieces.length > shown) pieces.push(`${report.pieces.length - shown} more`);
    const problems = listMeshProblems(report);
    return [
        `${name}: ${count(report.triangles, 'triangle')}, ${count(report.corners, 'corner')} once welded, box ${size}, bottom at y = ${report.box.min[1].toPrecision(3)}`,
        `  ${count(report.pieces.length, 'piece')}, by triangles: ${pieces.join(', ')}`,
        `  ${count(report.openEdges, 'open edge')}, ${report.nonManifoldEdges.toLocaleString('en')} non-manifold, ${count(report.insideOutFaces, 'face')} inside out, ${report.degenerate.toLocaleString('en')} degenerate, ${count(report.slivers, 'sliver')}`,
        `  verdict: ${problems.length > 0 ? problems.join('; ') : 'nothing looks wrong'}`,
    ];
}
