import type { RoomChoice } from '../sim/roomWalk.ts';
import { listMissingRooms } from '../sim/roomWalk.ts';
import type { Cell } from '../sim/roomPlan.ts';
import { parseRoom } from '../sim/roomPlan.ts';
import type { Drawing } from './drawing.ts';
import { isFloor, isSolid, listFloor } from './drawing.ts';
import type { PlacedPlan } from './drawingPlan.ts';

/** Something wrong with a drawing, and the cells to mark for it. */
export interface DrawingProblem {
    text: string;
    cells: readonly Cell[];
}

const STEPS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
] as const;

/** All floor in one piece with a cell, past whatever nobody can walk through. */
function listRegion(drawing: Drawing, from: Cell): Cell[] {
    const solid = new Set(
        drawing.things.flatMap((thing) => {
            if (!isSolid(thing)) return [];
            return Array.from({ length: thing.columns * thing.rows }, (_, index) =>
                [
                    thing.column + (index % thing.columns),
                    thing.row + Math.floor(index / thing.columns),
                ].join(),
            );
        }),
    );
    const found = new Map<string, Cell>();
    const next = [from];
    for (let cell = next.pop(); cell; cell = next.pop()) {
        const { column, row } = cell;
        const key = `${column},${row}`;
        if (found.has(key) || solid.has(key) || !isFloor(drawing, column, row)) continue;
        found.set(key, cell);
        for (const [x, y] of STEPS) next.push({ column: column + x, row: row + y });
    }
    return [...found.values()];
}

/** What is wrong with a room as it is drawn, in the words of `parseRoom`. The same is said once, for all of its cells. */
export function listDrawingProblems(drawing: Drawing, { plan, at }: PlacedPlan): DrawingProblem[] {
    if (listFloor(drawing).length === 0)
        return [{ text: 'Draw some floor first: hold the left button and drag', cells: [] }];
    const said = new Map<string, Cell[]>();
    for (const { row, column, text } of parseRoom(plan).problems) {
        const cell = { column: at.column + column - 1, row: at.row + row - 1 };
        said.set(text, [...(said.get(text) ?? []), ...listRegion(drawing, cell)]);
    }
    return [...said].map(([text, cells]) => ({ text, cells }));
}

/** What a place still needs before rifts can be there, in a sentence each. */
export const listPlaceProblems = (choices: readonly RoomChoice[], path: number): string[] =>
    // Those that are drawn wrong say so themselves.
    listMissingRooms(
        choices.filter(
            (choice) => !('drawn' in choice) || !parseRoom(choice.drawn).problems.length,
        ),
        { path },
    ).map(
        (missing) => `The place still needs ${missing.charAt(0).toLowerCase()}${missing.slice(1)}`,
    );

/** What a room is like that has nothing wrong with it. */
export function describeDrawing(drawing: Drawing, { plan }: PlacedPlan): string {
    const { room } = parseRoom(plan);
    const sides = new Set(room?.doors.map(({ side }) => side)).size;
    const groups = room?.groups.length ?? 0;
    const squareMetres = listFloor(drawing).length * 4;
    const who =
        room?.purpose?.is === 'boss'
            ? 'the boss'
            : groups > 0
              ? `${groups} group${groups === 1 ? '' : 's'} of monsters`
              : 'no fight';
    return `${squareMetres} m² of floor, doors on ${sides} side${sides === 1 ? '' : 's'}, ${who}`;
}
