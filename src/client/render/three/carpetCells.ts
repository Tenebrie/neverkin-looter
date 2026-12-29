import type { Dungeon } from '../../../sim/dungeon.ts';
import { isClear, isFloor } from './wallPieces.ts';

/** The cells around one, first the four at its sides and then those at its corners, as x to the right and z to the front. */
const AROUND = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
] as const;

/** What is on a cell: wall, carpet or anything else that it neither begins nor ends at, or bare floor. */
export const WALL = 1;
export const COVERED = 0;
export const BARE = -1;

/**
 * What is on each of the cells in `AROUND` one of floor. Carpet lies on every cell that touches a wall, also at a corner, and so
 * on this one if any of them is `WALL`. So it frames a room, goes on in front of its doors, and covers all of a passage.
 */
export function layCarpet(
    dungeon: Pick<Dungeon, 'rows'>,
    column: number,
    row: number,
): readonly number[] {
    const isWallAt = (x: number, z: number) => !isClear(dungeon, x, z);
    return AROUND.map(([dx, dz]) => {
        const [x, z] = [column + dx, row + dz];
        if (isWallAt(x, z)) return WALL;
        const isCovered =
            !isFloor(dungeon, x, z) || AROUND.some(([ax, az]) => isWallAt(x + ax, z + az));
        return isCovered ? COVERED : BARE;
    });
}
