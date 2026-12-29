import { expect, it } from 'vitest';
import { measureDownhill } from './floodedCells.ts';

const rows = ['########', '#......#', '#......#', '.......#', '########'];
const measure = (column: number, row: number) => measureDownhill({ rows }, column, row);

it('measures from the wall on the left', () => {
    expect(measure(1, 1)).toEqual([0, 1, 0, 1]);
    expect(measure(3, 1)).toEqual([2, 3, 2, 3]);
    // Not to the right, and no further than it matters.
    expect(measure(6, 1)).toEqual([3, 4, 3, 4]);
});

it('has no steps between rows whose walls are apart', () => {
    const [, , left, right] = measure(1, 2);
    const [below, belowRight] = measure(1, 3);
    expect([below, belowRight]).toEqual([left, right]);
});
