import { expect, it } from 'vitest';
import type { Cell, Turns } from './items.ts';
import { getCells, getSize, getTurnsInSlot } from './items.ts';

const SHAPES = [
    ['###', '#.#'],
    ['#', '#', '#', '#'],
    ['#.', '##'],
    ['##', '#.', '#.'],
];
const sorted = (cells: readonly Cell[]) =>
    [...cells].sort(([ax, ay], [bx, by]) => ay - by || ax - bx);

it('turns any shape within its box, by quarter turns clockwise', () => {
    for (const shape of SHAPES) {
        const { width, height } = getSize(getCells(shape));
        for (const turns of [0, 1, 2, 3] as const satisfies readonly Turns[]) {
            const cells = getCells(shape, turns);
            const size = getSize(cells);
            // A box on its side swaps its width and height.
            expect(size).toEqual(
                turns % 2 === 0 ? { width, height } : { width: height, height: width },
            );
            for (const [x, y] of cells) {
                expect(x).toBeGreaterThanOrEqual(0);
                expect(y).toBeGreaterThanOrEqual(0);
            }
            expect(cells).toHaveLength(getCells(shape).length);
        }
    }
});

it('turns a shape the same way, whether at once or a quarter at a time', () => {
    // The L of a boot: its foot points right, then down, then left, then up.
    expect(sorted(getCells(['#.', '##'], 1))).toEqual(
        sorted([
            [0, 0],
            [1, 0],
            [0, 1],
        ]),
    );
    expect(sorted(getCells(['#.', '##'], 2))).toEqual(
        sorted([
            [0, 0],
            [1, 0],
            [1, 1],
        ]),
    );
    expect(sorted(getCells(['#.', '##'], 3))).toEqual(
        sorted([
            [1, 0],
            [0, 1],
            [1, 1],
        ]),
    );
    // Upside down, the saddlebags hang from their strap at the bottom.
    expect(sorted(getCells(['###', '#.#'], 2))).toEqual(
        sorted([
            [0, 0],
            [2, 0],
            [0, 1],
            [1, 1],
            [2, 1],
        ]),
    );
});

it('lays an item in a slot as in the bag, or turned if that fits better', () => {
    const slot = { size: { width: 3, height: 1 } };
    expect(getTurnsInSlot({ shape: ['###'] }, slot)).toBe(0);
    expect(getTurnsInSlot({ shape: ['#', '#'] }, slot)).toBe(1);
    // Too large either way, so whichever sticks out less.
    expect(getTurnsInSlot({ shape: ['##', '##'] }, slot)).toBe(0);
    expect(getTurnsInSlot({ shape: ['#####', '#####'] }, { size: { width: 2, height: 4 } })).toBe(
        1,
    );
});
