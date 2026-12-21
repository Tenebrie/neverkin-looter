import { describe, expect, it } from 'vitest';
import { describeMeshReport, inspectMesh, listMeshProblems, type Vector } from './meshReport.ts';

/** The faces of a unit cube, each a quad of corners going round counter-clockwise from outside. */
const CUBE_QUADS: Vector[][] = [
    [
        [0, 0, 0],
        [0, 0, 1],
        [0, 1, 1],
        [0, 1, 0],
    ],
    [
        [1, 0, 0],
        [1, 1, 0],
        [1, 1, 1],
        [1, 0, 1],
    ],
    [
        [0, 0, 0],
        [1, 0, 0],
        [1, 0, 1],
        [0, 0, 1],
    ],
    [
        [0, 1, 0],
        [0, 1, 1],
        [1, 1, 1],
        [1, 1, 0],
    ],
    [
        [0, 0, 0],
        [0, 1, 0],
        [1, 1, 0],
        [1, 0, 0],
    ],
    [
        [0, 0, 1],
        [1, 0, 1],
        [1, 1, 1],
        [0, 1, 1],
    ],
];

/**
 * A cube's 12 triangles, nine numbers to each, with every corner written out again for each
 * triangle as GLB files split them. Leaves out the triangles named in `without`.
 */
function createCube(at: Vector = [0, 0, 0], size = 1, without: number[] = []): number[] {
    const triangles = CUBE_QUADS.flatMap(([a, b, c, d]) => [
        [a!, b!, c!],
        [a!, c!, d!],
    ]);
    return triangles
        .filter((_, index) => !without.includes(index))
        .flatMap((corners) => corners.flatMap((corner) => corner.map((v, i) => at[i]! + v * size)));
}

/** A tetrahedron's 4 triangles, its right angle at `at`, going round counter-clockwise from outside. */
function createTetrahedron(at: Vector, size: number): number[] {
    const [a, b, c, d]: Vector[] = [
        [0, 0, 0],
        [1, 0, 0],
        [0, 0, 1],
        [0, 1, 0],
    ];
    return [a, b, c, a, c, d, a, d, b, b, d, c].flatMap((corner) =>
        corner!.map((v, i) => at[i]! + v * size),
    );
}

/** The triangle at this place turned the other way round. */
function turnOver(positions: number[], triangle: number): number[] {
    const turned = [...positions];
    const at = triangle * 9;
    turned.splice(
        at + 3,
        6,
        ...positions.slice(at + 6, at + 9),
        ...positions.slice(at + 3, at + 6),
    );
    return turned;
}

describe('inspectMesh', () => {
    it('finds nothing wrong with a closed cube on the ground, once its corners are welded', () => {
        const { report, marks } = inspectMesh(createCube([-0.5, 0, -0.5]));
        expect(report).toMatchObject({
            triangles: 12,
            corners: 8,
            box: { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5], size: [1, 1, 1] },
            isOnGround: true,
            openEdges: 0,
            nonManifoldEdges: 0,
            insideOutFaces: 0,
            degenerate: 0,
            slivers: 0,
        });
        expect(report.pieces).toEqual([
            { triangles: 12, size: 1, gap: 0, isClosed: true, openEdges: 0, center: [0, 0.5, 0] },
        ]);
        expect(marks).toEqual({
            looseFaces: [],
            insideOutFaces: [],
            openEdges: [],
            nonManifoldEdges: [],
        });
        expect(listMeshProblems(report)).toEqual([]);
        expect(describeMeshReport('cube.glb', report).at(-1)).toBe(
            '  verdict: nothing looks wrong',
        );
    });

    it('counts the rim of a missing face as open edges, and marks where they are', () => {
        // The cube without its top.
        const { report, marks } = inspectMesh(createCube([0, 0, 0], 1, [6, 7]));
        expect(report.openEdges).toBe(4);
        expect(report.pieces[0]).toMatchObject({ isClosed: false, openEdges: 4 });
        expect(marks.openEdges).toHaveLength(4 * 6);
        expect(marks.openEdges.filter((_, i) => i % 3 === 1).every((y) => y === 1)).toBe(true);
        expect(listMeshProblems(report)).toEqual([
            '4 open edges in 1 piece: 10 triangles, 100% of the size',
        ]);
    });

    it('finds a face turned the other way than its neighbours, and a closed piece turned inside out', () => {
        const cube = createCube();
        const oneTurned = inspectMesh(turnOver(cube, 5));
        expect(oneTurned.report.insideOutFaces).toBe(1);
        expect(oneTurned.marks.insideOutFaces).toEqual([5]);
        expect(listMeshProblems(oneTurned.report)).toEqual(['1 face inside out']);

        let allTurned = cube;
        for (let triangle = 0; triangle < 12; triangle++) allTurned = turnOver(allTurned, triangle);
        expect(inspectMesh(allTurned).report.insideOutFaces).toBe(12);
        expect(inspectMesh(createTetrahedron([0, 0, 0], 1)).report.insideOutFaces).toBe(0);
    });

    it('takes the way most faces of a flat sheet go as outward', () => {
        const [, , floor] = CUBE_QUADS;
        const [a, b, c, d] = floor!;
        const sheet = [a, b, c, a, c, d, a, d, [-1, 0, 1], a, [-1, 0, 1], [-1, 0, 0]].flatMap(
            (corner) => corner!,
        );
        expect(inspectMesh(sheet).report).toMatchObject({ openEdges: 6, insideOutFaces: 0 });
        expect(inspectMesh(turnOver(sheet, 3)).marks.insideOutFaces).toEqual([3]);
    });

    it('finds a small piece far from the rest, and marks its faces', () => {
        const positions = [...createCube([0, 0, 0], 4), ...createTetrahedron([6, 0, 0], 0.5)];
        const { report, marks } = inspectMesh(positions);
        const [main, loose] = report.pieces;
        const diagonal = Math.hypot(6.5, 4, 4);
        expect(report.pieces).toHaveLength(2);
        expect(main).toMatchObject({ triangles: 12, isClosed: true });
        expect(main!.size).toBeCloseTo(Math.hypot(4, 4, 4) / diagonal);
        expect(main!.gap).toBeCloseTo(2 / diagonal);
        expect(loose).toMatchObject({ triangles: 4, isClosed: true, center: [6.25, 0.25, 0.25] });
        expect(loose!.gap).toBeCloseTo(2 / diagonal);
        expect(marks.looseFaces).toEqual([12, 13, 14, 15]);
        expect(listMeshProblems(report)).toEqual([
            'a loose piece of 4 triangles, 10% of the size, 23% away from the rest',
        ]);
    });

    it('measures from corners to faces, so a piece resting on a large face is not apart', () => {
        // The tetrahedron stands in the middle of the cube's top, far from any of its corners.
        const { report, marks } = inspectMesh([
            ...createCube([0, 0, 0], 4),
            ...createTetrahedron([1.5, 4, 1.5], 1),
        ]);
        expect(report.pieces.map((piece) => piece.gap)).toEqual([0, 0]);
        expect(marks.looseFaces).toEqual([]);
        expect(listMeshProblems(report)).toEqual([]);
    });

    it('calls tiny pieces specks, even where they touch the rest', () => {
        const { report, marks } = inspectMesh([
            ...createCube([0, 0, 0], 4),
            ...createTetrahedron([1, 4, 1], 0.1),
        ]);
        expect(marks.looseFaces).toEqual([12, 13, 14, 15]);
        expect(listMeshProblems(report)).toEqual(['1 speck under 3% of the size (4 triangles)']);
    });

    it('lets large pieces apart from each other be', () => {
        const { report } = inspectMesh([...createCube([0, 0, 0], 1), ...createCube([3, 0, 0], 1)]);
        const gap = 2 / Math.hypot(4, 1, 1);
        expect(report.pieces.map((piece) => piece.gap)).toEqual([gap, gap]);
        expect(listMeshProblems(report)).toEqual([]);
    });

    it('counts edges shared by more than two faces', () => {
        // Three fins on one edge, from (0, 0, 0) to (0, 1, 0).
        const fins = [
            [1, 0, 0],
            [0, 0, 1],
            [-1, 0, 0],
        ].flatMap((tip) => [0, 0, 0, 0, 1, 0, ...tip]);
        const { report, marks } = inspectMesh(fins);
        expect(report.nonManifoldEdges).toBe(1);
        expect(marks.nonManifoldEdges).toEqual([0, 0, 0, 0, 1, 0]);
        expect(report.openEdges).toBe(6);
    });

    it('counts triangles without area and slivers', () => {
        const positions = [
            ...createCube(),
            // Its corners on one line.
            ...[0, 2, 0, 1, 2, 0, 2, 2, 0],
            // About half a degree at its sharpest corner.
            ...[0, 3, 0, 1, 3, 0, 0.5, 3.005, 0],
        ];
        const { report } = inspectMesh(positions);
        expect(report).toMatchObject({ degenerate: 1, slivers: 1 });
        expect(listMeshProblems(report)).toContain('1 degenerate triangle');
        expect(listMeshProblems(report)).toContain('7% of the triangles are slivers');
    });

    it('says where the bottom is when it is not on the ground', () => {
        const { report } = inspectMesh(createCube([0, -0.5, 0]));
        expect(report.isOnGround).toBe(false);
        expect(listMeshProblems(report)).toEqual(['its bottom is at y = -0.500, not 0']);
    });
});
