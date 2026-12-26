import type { Dungeon } from '../../../sim/dungeon.ts';
import { isGround, isWall } from '../dungeonCells.ts';
import type { WallPieceDef, WallsDef } from '../../../sim/tileset.ts';

/** A piece of wall and where it goes, in the dungeon's own coordinates. */
export interface PlacedWall {
    piece: WallPieceDef;
    /** The middle of its front, on the edge between wall and floor. */
    x: number;
    z: number;
    /** Quarter turns around the up axis, counterclockwise as seen from above, from facing +z. */
    quarters: number;
}

/**
 * The ways a wall can face, as the way from a solid cell to the floor in front of it. Those that the
 * camera sees best come first, so that they get the striking pieces. The first one faces it.
 */
const SIDES = [
    { x: 0, z: 1, quarters: 0 },
    { x: 1, z: 0, quarters: 1 },
    { x: -1, z: 0, quarters: 3 },
    { x: 0, z: -1, quarters: 2 },
] as const;

type Rows = Pick<Dungeon, 'rows'>;
/** Whether there is anything but wall, so that light gets there and walls beside it are seen. */
export const isClear = ({ rows }: Rows, column: number, row: number): boolean =>
    !isWall(rows[row]?.[column]);
/** Whether there is floor, whatever stands on it. */
export const isFloor = ({ rows }: Rows, column: number, row: number): boolean =>
    isGround(rows[row]?.[column]);
/** Whether there is water with nothing in it. */
const isOpenWater = ({ rows }: Rows, column: number, row: number): boolean =>
    rows[row]?.[column] === '~';

/** What a row of pieces is between: they stand on one, and face the other. */
interface Edge {
    on: (dungeon: Rows, column: number, row: number) => boolean;
    before: (dungeon: Rows, column: number, row: number) => boolean;
}
const WALL_EDGE: Edge = { on: (...at) => !isClear(...at), before: isClear };
/** Along the floor beside water. */
export const POOL_EDGE: Edge = { on: isFloor, before: isOpenWater };

/** From 0 to 1, always the same for the same numbers. */
function rollAt(column: number, row: number, quarters: number, which: number): number {
    let state = Math.imul(column + 1, 0x9e3779b1) ^ Math.imul(row + 1, 0x85ebca77);
    state ^= Math.imul(quarters * 2 + which + 1, 0xc2b2ae3d);
    for (const factor of [0x2c1b3c6d, 0x297a2d39])
        state = Math.imul(state ^ (state >>> 15), factor);
    return ((state ^ (state >>> 15)) >>> 0) / 2 ** 32;
}

function pickByWeight(pieces: readonly WallPieceDef[], roll: number): WallPieceDef | undefined {
    let left = roll * pieces.reduce((sum, { weight }) => sum + weight, 0);
    return pieces.find(({ weight }) => (left -= weight) < 0) ?? pieces.at(-1);
}

/**
 * Covers every side of a solid cell that faces the floor or water with one piece, or every edge of
 * another kind. It goes only by the dungeon, so every client gets the same walls.
 */
export function chooseWallPieces(
    dungeon: Pick<Dungeon, 'rows' | 'cell'>,
    { pieces, repeat = 0 }: Pick<WallsDef, 'pieces' | 'repeat'>,
    { on, before }: Edge = WALL_EDGE,
): PlacedWall[] {
    const { rows, cell } = dungeon;
    const fitsAnywhere = ({ cells = 1, apart, facesCamera = false, inRow }: WallPieceDef) =>
        cells === 1 && apart === undefined && !facesCamera && inRow === undefined;
    if (!pieces.some(fitsAnywhere)) throw new Error('Walls need a common piece for a single cell');
    const columns = Math.max(0, ...rows.map((line) => line.length));
    const placed: PlacedWall[] = [];
    for (const { x: toX, z: toZ, quarters } of SIDES) {
        // Walls that face north or south run along x, the others along z.
        const isAlongX = toX === 0;
        const at = (line: number, along: number) =>
            isAlongX ? ([along, line] as const) : ([line, along] as const);
        const isEdge = (line: number, along: number) => {
            const [column, row] = at(line, along);
            return on(dungeon, column, row) && before(dungeon, column + toX, row + toZ);
        };
        const [lines, length] = isAlongX ? [rows.length, columns] : [columns, rows.length];
        // One further on both sides, for floor at the very edge.
        for (let line = -1; line <= lines; line++) {
            /** The last common one, and the one right before with how many of it are in a row. */
            let last: WallPieceDef | undefined;
            let same: { piece?: WallPieceDef; count: number } = { count: 0 };
            for (let along = 0; along < length;) {
                if (!isEdge(line, along)) {
                    last = undefined;
                    same = { count: 0 };
                    along++;
                    continue;
                }
                const place = (cells: number) => {
                    const [column, row] = at(line, along + (cells - 1) / 2);
                    return {
                        x: (column + 0.5 + toX / 2) * cell,
                        z: (row + 0.5 + toZ / 2) * cell,
                    };
                };
                const fits = (piece: WallPieceDef) => {
                    const { cells = 1, apart, facesCamera = false, inRow = Infinity } = piece;
                    if (facesCamera && quarters !== 0) return false;
                    if (same.piece === piece && same.count >= inRow) return false;
                    for (let i = 1; i < cells; i++) if (!isEdge(line, along + i)) return false;
                    if (apart === undefined) return true;
                    const { x, z } = place(cells);
                    return placed.every(
                        (other) =>
                            other.piece !== piece || Math.hypot(other.x - x, other.z - z) >= apart,
                    );
                };
                const [column, row] = at(line, along);
                const roll = (which: number) => rollAt(column, row, quarters, which);
                let piece = pickByWeight(pieces.filter(fits), roll(0));
                if (!piece) throw new Error('No piece of wall fits');
                if (piece.apart === undefined) {
                    if (last && fits(last) && roll(1) < repeat) piece = last;
                    last = piece;
                }
                same = { piece, count: same.piece === piece ? same.count + 1 : 1 };
                const { cells = 1 } = piece;
                placed.push({ piece, ...place(cells), quarters });
                along += cells;
            }
        }
    }
    return placed;
}
