import { expect, it } from 'vitest';
import { BARE, COVERED, layCarpet, WALL } from './carpetCells.ts';

const rows = [
    '############',
    '#......#####',
    '#...........',
    '#...........',
    '#..x...#####',
    '#......#####',
    '############',
];
const layAt = (column: number, row: number) => layCarpet({ rows }, column, row);

it('frames a room, goes on in front of its doors, and covers all of a passage', () => {
    const drawn = rows.map((line, row) =>
        [...line]
            .map((cell, column) => {
                if (cell === '#') return '#';
                return layAt(column, row).includes(WALL) ? 'c' : '.';
            })
            .join(''),
    );
    expect(drawn).toEqual([
        '############',
        '#cccccc#####',
        '#c....cccccc',
        '#c....cccccc',
        '#c....c#####',
        '#cccccc#####',
        '############',
    ]);
});

it('knows where it begins at a wall, and where it ends on the floor', () => {
    // Left, right, back and front, and then the corners.
    const sides = [WALL, BARE, COVERED, COVERED];
    expect(layAt(1, 3)).toEqual([...sides, WALL, BARE, WALL, BARE]);
});

it('ends nowhere in a passage', () => {
    expect(layAt(9, 2)).not.toContain(BARE);
});
