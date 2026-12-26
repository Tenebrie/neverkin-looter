import { describe, expect, it } from 'vitest';
import type { PlacedWall } from './wallPieces.ts';
import { chooseWallPieces, isFloor, POOL_EDGE } from './wallPieces.ts';

const walls = {
    pieces: [
        { file: 'brick', weight: 3 },
        { file: 'planks', weight: 2 },
        { file: 'containers', weight: 2, cells: 2, apart: 12 },
        { file: 'stairs', weight: 1, apart: 20, facesCamera: true },
        { file: 'tyres', weight: 3, inRow: 2 },
    ],
    repeat: 0.5,
};

/** Rooms with cut corners and pillars, a round one, passages with bends, and floor at the very edge. */
const PLAN = [
    '################.###',
    '##......########.###',
    '#........#######.###',
    '#..o..o......###..##',
    '#............####..#',
    '#..o..o..###..##....',
    '##......####..#.....',
    '####..#####..##.....',
    '####..####..######.#',
    '##.....###..#....#.#',
    '#.......#.........##',
    '##.....##########.##',
];
const turnOver = (rows: readonly string[]) =>
    Array.from({ length: rows[0]?.length ?? 0 }, (_, column) =>
        rows.map((line) => line[column]).join(''),
    );
const dungeons = [
    PLAN,
    [...PLAN].reverse(),
    turnOver(PLAN),
    [...PLAN, ...[...PLAN].reverse()].map((line) => line.repeat(4)),
].map((rows) => ({ rows, cell: 2 }));

/** Every edge between floor and what is solid, as its middle and the way to the floor. */
function listSides({ rows, cell }: { rows: readonly string[]; cell: number }): string[] {
    const sides: string[] = [];
    for (let row = -1; row <= rows.length; row++) {
        for (let column = -1; column <= (rows[0]?.length ?? 0); column++) {
            if (isFloor({ rows }, column, row)) continue;
            for (const [x, z] of [
                [0, 1],
                [1, 0],
                [0, -1],
                [-1, 0],
            ] as const) {
                if (!isFloor({ rows }, column + x, row + z)) continue;
                sides.push(nameSide((column + 0.5 + x / 2) * cell, (row + 0.5 + z / 2) * cell, x));
            }
        }
    }
    return sides.sort();
}
/** `x` alone tells two walls apart that share an edge, because there are none back to back. */
const nameSide = (x: number, z: number, toX: number) => `${x},${z} ${Math.abs(toX)}`;

/** The edges that a piece covers, by its place, its turn and its width. */
function listCovered({ piece: { cells = 1 }, x, z, quarters }: PlacedWall, cell: number) {
    const isAlongX = quarters % 2 === 0;
    return Array.from({ length: cells }, (_, i) => {
        const along = (i - (cells - 1) / 2) * cell;
        return nameSide(x + (isAlongX ? along : 0), z + (isAlongX ? 0 : along), isAlongX ? 0 : 1);
    });
}

describe('the walls of a dungeon', () => {
    it('are not around something large that stands on the floor', () => {
        const around = (inside: string) =>
            chooseWallPieces(
                { rows: ['#####', '#...#', `#.${inside}.#`, '#...#', '#####'], cell: 2 },
                walls,
            );
        expect(around('x')).toEqual(around('.'));
        expect(around('#').length).toBeGreaterThan(around('.').length);
    });

    it.each(dungeons)('are the same for the same dungeon', (dungeon) => {
        expect(chooseWallPieces(dungeon, walls)).toEqual(
            chooseWallPieces(structuredClone(dungeon), walls),
        );
    });

    it.each(dungeons)('cover every side once, and nothing else', (dungeon) => {
        const placed = chooseWallPieces(dungeon, walls);
        const covered = placed.flatMap((wall) => listCovered(wall, dungeon.cell)).sort();
        expect(covered).toEqual(listSides(dungeon));
    });

    it.each(dungeons)('never have two equal striking pieces close together', (dungeon) => {
        const placed = chooseWallPieces(dungeon, walls);
        for (const piece of walls.pieces) {
            if (piece.apart === undefined) continue;
            const same = placed.filter((one) => one.piece === piece);
            for (const [index, one] of same.entries())
                for (const other of same.slice(index + 1))
                    expect(Math.hypot(one.x - other.x, one.z - other.z)).toBeGreaterThanOrEqual(
                        piece.apart,
                    );
        }
    });

    it.each(dungeons)('show some pieces only to the camera', (dungeon) => {
        const placed = chooseWallPieces(dungeon, walls);
        const stairs = placed.filter(({ piece }) => piece.file === 'stairs');
        expect(stairs.length).toBeGreaterThan(0);
        for (const { quarters } of stairs) expect(quarters).toBe(0);
    });

    it('have no longer rows of a piece than it may have', () => {
        const rows = ['#'.repeat(202), `#${'.'.repeat(200)}#`, '#'.repeat(202)];
        const placed = chooseWallPieces({ cell: 2, rows }, walls);
        const north = placed.filter(({ quarters }) => quarters === 0);
        const names = north.map(({ piece }) => piece.file[0]).join('');
        expect(names).toContain('tt');
        expect(names).not.toContain('ttt');
        expect(names).toContain('bbb');
    });

    it('face the floor in front of them', () => {
        const placed = chooseWallPieces(
            { cell: 2, rows: ['###', '#.#', '###'] },
            { pieces: [{ file: 'brick', weight: 1 }] },
        );
        const faced = placed.map(({ x, z, quarters }) => {
            const turn = (quarters * Math.PI) / 2;
            return [Math.round(x + Math.sin(turn)), Math.round(z + Math.cos(turn))];
        });
        expect(faced).toEqual(Array.from({ length: 4 }, () => [3, 3]));
    });

    it('take a wide piece only where there is room for all of it', () => {
        const pieces = [
            { file: 'brick', weight: 0.001 },
            { file: 'wide', weight: 1000, cells: 2 },
        ];
        const rows = ['#####', '#...#', '#####'];
        const files = chooseWallPieces({ cell: 2, rows }, { pieces }).map(
            ({ piece }) => piece.file,
        );
        // Three cells along the north and the south, and one at each end.
        expect(files.filter((file) => file === 'wide')).toHaveLength(2);
        expect(files.filter((file) => file === 'brick')).toHaveLength(4);
    });

    it('are not around water, which has an edge of its own that faces it', () => {
        const rows = ['######', '#....#', '#.~~.#', '#.~,.#', '#....#', '######'];
        const dry = rows.map((line) => line.replace(/[~,]/g, '.'));
        const inside = (all: readonly PlacedWall[]) =>
            all.filter(({ x, z }) => x > 2 && x < 10 && z > 2 && z < 10);
        expect(chooseWallPieces({ rows, cell: 2 }, walls)).toEqual(
            chooseWallPieces({ rows: dry, cell: 2 }, walls),
        );
        const edge = { pieces: [{ file: 'railing', weight: 1 }], repeat: 1 };
        const around = inside(chooseWallPieces({ rows, cell: 2 }, edge, POOL_EDGE));
        // Two on each side, but for the cell where something comes up out of the water, which is open on two sides.
        expect(around).toHaveLength(6);
        for (const { x, z, quarters } of around) {
            const [dx = 0, dz = 0] =
                [
                    [0, 1],
                    [1, 0],
                    [0, -1],
                    [-1, 0],
                ][quarters] ?? [];
            expect(rows[Math.floor((z + dz) / 2)]?.[Math.floor((x + dx) / 2)]).toBe('~');
        }
    });

    it('need a common piece of a single cell', () => {
        const pieces = [{ file: 'wide', weight: 1, cells: 2 }];
        expect(() => chooseWallPieces({ cell: 2, rows: PLAN }, { pieces })).toThrow('common piece');
    });
});
