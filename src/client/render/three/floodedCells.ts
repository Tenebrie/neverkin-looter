import type { Dungeon } from '../../../sim/dungeon.ts';
import { isFloor } from './wallPieces.ts';

/** Nothing further than this many cells from a wall is of interest. */
const MOST = 3;

/** How many cells of floor are between this one and what ends the floor on its left. */
function countToLeft(dungeon: Pick<Dungeon, 'rows'>, column: number, row: number): number {
    let count = 0;
    while (count < MOST && isFloor(dungeon, column - count - 1, row)) count++;
    return count;
}

/**
 * How many cells away the wall on the left is from the back left, back right, front left and front right corner of a cell. Where
 * the row beside it has its wall elsewhere, the corners between them are halfway, so that the water has no steps.
 */
export function measureDownhill(
    dungeon: Pick<Dungeon, 'rows'>,
    column: number,
    row: number,
): readonly [number, number, number, number] {
    const own = countToLeft(dungeon, column, row);
    const [back, front] = [-1, 1].map((side) =>
        isFloor(dungeon, column, row + side)
            ? (own + countToLeft(dungeon, column, row + side)) / 2
            : own,
    ) as [number, number];
    return [back, back + 1, front, front + 1];
}
