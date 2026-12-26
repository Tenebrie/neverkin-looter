import { DRAWING_SPACE } from '../net/roomChanges.ts';
import type { Cell, RoomPiece } from '../sim/roomPlan.ts';

// A room while it is drawn: which cells are floor, and what stands on them or in its walls. Nothing here changes a
// drawing, everything returns another one.

/** A rectangle of cells. */
export interface Area extends Cell {
    columns: number;
    rows: number;
}

/** What only one of can be in a room, as it says what the room is for. */
const PURPOSES = ['chest', 'arrival', 'boss'] as const;
export const MARK_KINDS = ['door', 'group', 'pillar', 'clutter', ...PURPOSES] as const;
export type MarkKind = (typeof MARK_KINDS)[number];

/** Groups of monsters count in their order. A piece keeps the letter that it had in its plan, if it had one. */
export type Thing = Area &
    ({ kind: MarkKind } | { kind: 'piece'; piece: RoomPiece; letter?: string });

export interface Drawing {
    /** By row, then column. All that isn't floor is wall. There is floor under everything but doors. */
    floor: readonly (readonly boolean[])[];
    things: readonly Thing[];
}

/** Of two cells side by side. */
const DOOR_LENGTH = 2;
/** As many as a plan can count. */
export const MOST_GROUPS = 9;

const RANGE = Array.from({ length: DRAWING_SPACE }, (_, at) => at);

export const emptyDrawing: Drawing = {
    floor: RANGE.map(() => RANGE.map(() => false)),
    things: [],
};

export const isPurpose = ({ kind }: Thing): boolean =>
    (PURPOSES as readonly string[]).includes(kind);

export const isFloor = ({ floor }: Pick<Drawing, 'floor'>, column: number, row: number): boolean =>
    floor[row]?.[column] === true;

/** Whether a cell can be floor. Around it, there has to be room for walls. */
export const canBeFloor = ({ column, row }: Cell): boolean =>
    column > 0 && row > 0 && column < DRAWING_SPACE - 1 && row < DRAWING_SPACE - 1;

export const covers = (area: Area, column: number, row: number): boolean =>
    column >= area.column &&
    row >= area.row &&
    column < area.column + area.columns &&
    row < area.row + area.rows;

export const listCells = ({ column, row, columns, rows }: Area): Cell[] =>
    Array.from({ length: columns * rows }, (_, index) => ({
        column: column + (index % columns),
        row: row + Math.floor(index / columns),
    }));

export const listFloor = ({ floor }: Pick<Drawing, 'floor'>): Cell[] =>
    floor.flatMap((line, row) => line.flatMap((is, column) => (is ? [{ column, row }] : [])));

/** Makes these cells floor, or wall. Those that can't be floor stay as they are. */
export function paint(
    { floor, things }: Drawing,
    cells: readonly Cell[],
    isFloorNow: boolean,
): Drawing {
    const next = floor.map((line) => [...line]);
    for (const cell of cells) {
        const line = next[cell.row];
        if (line && canBeFloor(cell)) line[cell.column] = isFloorNow;
    }
    return { floor: next, things };
}

/** The room with its walls around it, or undefined without any floor. Something large can stand in place of a wall. */
export function getFrame(drawing: Drawing): Area | undefined {
    const pieces = drawing.things.filter(({ kind }) => kind === 'piece');
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { column, row } of listFloor(drawing)) {
        const edge = pieces.some((piece) => covers(piece, column, row)) ? 0 : 1;
        left = Math.min(left, column - edge);
        top = Math.min(top, row - edge);
        right = Math.max(right, column + edge);
        bottom = Math.max(bottom, row + edge);
    }
    if (left > right) return undefined;
    return { column: left, row: top, columns: right - left + 1, rows: bottom - top + 1 };
}

const isAcross = ({ columns }: Area) => columns === DOOR_LENGTH;

/** The cells in front of a door, inside of the room, or undefined for one that isn't in the outer wall. */
function getInside(door: Area, frame: Area): Cell[] | undefined {
    const { column, row } = door;
    const [x, y] = isAcross(door)
        ? [0, row === frame.row ? 1 : row === frame.row + frame.rows - 1 ? -1 : 0]
        : [column === frame.column ? 1 : column === frame.column + frame.columns - 1 ? -1 : 0, 0];
    if (x === 0 && y === 0) return undefined;
    return listCells(door).map((cell) => ({ column: cell.column + x, row: cell.row + y }));
}

/** What one can't walk through. */
const isSolid = ({ kind }: Thing) => kind === 'pillar' || kind === 'piece';

/** Whether a door is in the outer wall, with free floor along all of it, and no other door next to it. */
function fitsDoor(drawing: Drawing, door: Area, others: readonly Thing[], frame: Area): boolean {
    const inside = getInside(door, frame);
    if (!inside) return false;
    const isFree = ({ column, row }: Cell) =>
        isFloor(drawing, column, row) &&
        !others.some((thing) => isSolid(thing) && covers(thing, column, row));
    if (!inside.every(isFree)) return false;
    if (listCells(door).some(({ column, row }) => isFloor(drawing, column, row))) return false;
    // Two in a row would be one that is too wide.
    const around = isAcross(door)
        ? { ...door, column: door.column - 1, columns: DOOR_LENGTH + 2 }
        : { ...door, row: door.row - 1, rows: DOOR_LENGTH + 2 };
    return !others.some(
        (other) =>
            other.kind === 'door' &&
            listCells(other).some(({ column, row }) => covers(around, column, row)),
    );
}

/** Whether something stands on free floor, and not in front of a door if nobody could walk past it. */
function fitsOnFloor(
    drawing: Drawing,
    thing: Thing,
    others: readonly Thing[],
    frame: Area,
): boolean {
    const kept = isSolid(thing)
        ? others.flatMap((other) => (other.kind === 'door' ? (getInside(other, frame) ?? []) : []))
        : [];
    return listCells(thing).every(
        ({ column, row }) =>
            isFloor(drawing, column, row) &&
            !others.some((other) => covers(other, column, row)) &&
            !kept.some((cell) => cell.column === column && cell.row === row),
    );
}

const fits = (drawing: Drawing, thing: Thing, others: readonly Thing[], frame: Area) =>
    thing.kind === 'door'
        ? fitsDoor(drawing, thing, others, frame)
        : fitsOnFloor(drawing, thing, others, frame);

/** Whether walls meet at this cell. */
const isCorner = (drawing: Drawing, { column, row }: Cell) =>
    isFloor(drawing, column - 1, row) !== isFloor(drawing, column + 1, row) &&
    isFloor(drawing, column, row - 1) !== isFloor(drawing, column, row + 1);

const getMiddle = ({ column, row, columns, rows }: Area) => ({
    x: column + columns / 2,
    y: row + rows / 2,
});

/**
 * Something at the closest place to where it is where it fits, among `others`: doors in the outer wall, clutter in corners,
 * and everything else on free floor. Undefined if it fits nowhere.
 */
export function findPlace(
    drawing: Drawing,
    thing: Thing,
    others: readonly Thing[] = drawing.things,
): Thing | undefined {
    const frame = getFrame(drawing);
    if (!frame) return undefined;
    const middle = getMiddle(thing);
    const shapes =
        thing.kind === 'door'
            ? [
                  { columns: DOOR_LENGTH, rows: 1 },
                  { columns: 1, rows: DOOR_LENGTH },
              ]
            : [{ columns: thing.columns, rows: thing.rows }];
    const places = shapes
        .flatMap((shape) =>
            RANGE.flatMap((row) =>
                RANGE.map((column): Thing => ({ ...thing, ...shape, column, row })),
            ),
        )
        .map((place) => {
            const { x, y } = getMiddle(place);
            return { place, far: Math.hypot(x - middle.x, y - middle.y) };
        })
        .sort((a, b) => a.far - b.far)
        .map(({ place }) => place);
    const fitting = (place: Thing) => fits(drawing, place, others, frame);
    const inCorner =
        thing.kind === 'clutter'
            ? places.find((place) => isCorner(drawing, place) && fitting(place))
            : undefined;
    return inCorner ?? places.find(fitting);
}

/**
 * The drawing after its floor has changed: doors go to the closest wall where they fit again, and what has lost its floor
 * is gone.
 */
export function settle(drawing: Drawing): Drawing {
    const frame = getFrame(drawing);
    const standing = drawing.things.filter(
        (thing) =>
            thing.kind === 'door' ||
            listCells(thing).every(({ column, row }) => isFloor(drawing, column, row)),
    );
    if (!frame) return { ...drawing, things: [] };
    // Those that fit stay, wherever others go.
    const isLost = (thing: Thing) =>
        thing.kind === 'door' &&
        !fitsDoor(
            drawing,
            thing,
            standing.filter((other) => other !== thing),
            frame,
        );
    const lost = new Set(standing.filter(isLost));
    const things = standing.reduce<Thing[]>((some, thing, index) => {
        if (!lost.has(thing)) return [...some, thing];
        const others = [...some, ...standing.slice(index + 1).filter((other) => !lost.has(other))];
        const place = findPlace(drawing, thing, others);
        return place ? [...some, place] : some;
    }, []);
    return { ...drawing, things };
}

/** Whether there is room for one more of a kind. */
export const canAdd = ({ things }: Drawing, kind: Thing['kind']): boolean =>
    kind !== 'group' || things.filter((thing) => thing.kind === 'group').length < MOST_GROUPS;

/** Adds something at the closest place where it fits, or returns undefined if it can't. It is the last of `things`. */
export function addThing(drawing: Drawing, thing: Thing): Drawing | undefined {
    if (!canAdd(drawing, thing.kind)) return undefined;
    const others = isPurpose(thing)
        ? drawing.things.filter((other) => !isPurpose(other))
        : drawing.things;
    const place = findPlace(drawing, thing, others);
    return place && { ...drawing, things: [...others, place] };
}

/** Moves something to the closest place where it fits. It stays where it is if there is none. */
export function moveThing(drawing: Drawing, index: number, to: Cell): Drawing {
    const thing = drawing.things[index];
    if (!thing) return drawing;
    const place = findPlace(drawing, { ...thing, ...to }, drawing.things.toSpliced(index, 1));
    return place ? { ...drawing, things: drawing.things.with(index, place) } : drawing;
}

/** Whether something is as many of the same as fit, rather than one of a certain size. */
export const canResize = (thing: Thing): boolean =>
    thing.kind === 'piece' && thing.piece.fills === 'cell';

/** Makes something cover this area. It stays as it is if that isn't all free. */
export function resizeThing(drawing: Drawing, index: number, area: Area): Drawing {
    const thing = drawing.things[index];
    const frame = getFrame(drawing);
    if (!thing || !frame) return drawing;
    const { column, row, columns, rows } = area;
    const resized: Thing = { ...thing, column, row, columns, rows };
    if (!fits(drawing, resized, drawing.things.toSpliced(index, 1), frame)) return drawing;
    return { ...drawing, things: drawing.things.with(index, resized) };
}

export const removeThing = (drawing: Drawing, index: number): Drawing => ({
    ...drawing,
    things: drawing.things.toSpliced(index, 1),
});

/** The topmost thing on a cell, by its place in `things`, or -1. */
export const findThing = ({ things }: Drawing, column: number, row: number): number =>
    things.findLastIndex((thing) => covers(thing, column, row));
