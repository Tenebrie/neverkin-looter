import { DRAWING_SPACE } from '../net/roomChanges.ts';
import type { Cell, DoorMark, RoomPiece } from '../sim/roomPlan.ts';
import { DOOR_STEP } from '../sim/roomPlan.ts';

// A room while it is drawn: which cells are floor, and what stands on them or in its walls. Nothing here changes a
// drawing, everything returns another one.

/** A rectangle of cells. */
export interface Area extends Cell {
    columns: number;
    rows: number;
}

/** What only one of can be in a room, as it says what the room is for. */
const PURPOSES = ['chest', 'arrival', 'boss'] as const;
export const MARK_KINDS = ['door', 'group', 'pillar', 'clutter', 'water', ...PURPOSES] as const;
export type MarkKind = (typeof MARK_KINDS)[number];

/** Groups of monsters count in their order. A piece keeps the letter that it had in its plan, if it had one. */
export type Thing = Area &
    (
        | { kind: Exclude<MarkKind, 'door'> }
        | { kind: 'door'; mark: DoorMark }
        | { kind: 'piece'; piece: RoomPiece; letter?: string }
    );

export interface Drawing {
    /** By row, then column. All that isn't floor is wall. Everything but doors is on it, and water takes its place. */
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
export const isSolid = (thing: Thing): boolean =>
    thing.kind === 'pillar' ||
    thing.kind === 'water' ||
    (thing.kind === 'piece' && thing.piece.fills !== 'spot');

/** How far a door is from another in the same wall, or undefined if that is in another one. */
function getDoorGap(door: Area, other: Area): number | undefined {
    if (isAcross(door) !== isAcross(other)) return undefined;
    if (isAcross(door)) return door.row === other.row ? door.column - other.column : undefined;
    return door.column === other.column ? door.row - other.row : undefined;
}

/** How far a door is from all others in its wall. */
const listDoorGaps = (door: Area, others: readonly Thing[]): number[] =>
    others.flatMap((other) => (other.kind === 'door' ? (getDoorGap(door, other) ?? []) : []));

/** Whether a door is in the outer wall, with free floor along all of it, and in step with all others there. */
function fitsDoor(drawing: Drawing, door: Area, others: readonly Thing[], frame: Area): boolean {
    const inside = getInside(door, frame);
    if (!inside) return false;
    const isFree = ({ column, row }: Cell) =>
        isFloor(drawing, column, row) &&
        !others.some((thing) => isSolid(thing) && covers(thing, column, row));
    if (!inside.every(isFree)) return false;
    if (listCells(door).some(({ column, row }) => isFloor(drawing, column, row))) return false;
    return listDoorGaps(door, others).every((gap) => gap !== 0 && gap % DOOR_STEP === 0);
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

const getMiddle = ({ column, row, columns, rows }: Area) => ({
    x: column + columns / 2,
    y: row + rows / 2,
});

/** Every place on the drawing area for something of this size. */
const listPlaces = ({ columns, rows }: Pick<Area, 'columns' | 'rows'>): Area[] =>
    RANGE.flatMap((row) => RANGE.map((column) => ({ column, row, columns, rows })));

/** Whether a door begins on the grid of the drawing area, for those that have no other to go by. */
const isOnGrid = (door: Area) => (isAcross(door) ? door.column : door.row) % DOOR_STEP === 0;

/**
 * Where a door can go, among `others`. In a wall with other doors, that is in step with those. Any other wall has a grid,
 * unless there is no place for a door on it.
 */
export function listDoorPlaces(
    drawing: Drawing,
    others: readonly Thing[] = drawing.things,
): Area[] {
    const frame = getFrame(drawing);
    if (!frame) return [];
    const fitting = [
        ...listPlaces({ columns: DOOR_LENGTH, rows: 1 }),
        ...listPlaces({ columns: 1, rows: DOOR_LENGTH }),
    ].filter((door) => fitsDoor(drawing, door, others, frame));
    const getWall = (door: Area) => (isAcross(door) ? `row ${door.row}` : `column ${door.column}`);
    return [...Map.groupBy(fitting, getWall).values()].flatMap((places) => {
        const isInStep = places.some((door) => listDoorGaps(door, others).length > 0);
        const onGrid = places.filter(isOnGrid);
        return isInStep || onGrid.length === 0 ? places : onGrid;
    });
}

/**
 * Something at the closest place to where it is where it fits, among `others`: doors in the outer wall, and everything else
 * on free floor. Undefined if it fits nowhere.
 */
export function findPlace(
    drawing: Drawing,
    thing: Thing,
    others: readonly Thing[] = drawing.things,
): Thing | undefined {
    const frame = getFrame(drawing);
    if (!frame) return undefined;
    const middle = getMiddle(thing);
    const areas = thing.kind === 'door' ? listDoorPlaces(drawing, others) : listPlaces(thing);
    const places = areas
        .map((area) => {
            const { x, y } = getMiddle(area);
            return { place: { ...thing, ...area }, far: Math.hypot(x - middle.x, y - middle.y) };
        })
        .sort((a, b) => a.far - b.far)
        .map(({ place }) => place);
    return places.find((place) => fits(drawing, place, others, frame));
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

/** Changes what may lead through a door. */
export function markDoor(drawing: Drawing, index: number, mark: DoorMark): Drawing {
    const thing = drawing.things[index];
    if (thing?.kind !== 'door' || thing.mark === mark) return drawing;
    return { ...drawing, things: drawing.things.with(index, { ...thing, mark }) };
}

/** Whether something is as many of the same as fit, rather than one of a certain size. */
export const canResize = (thing: Thing): boolean =>
    thing.kind === 'water' || (thing.kind === 'piece' && thing.piece.fills !== 'block');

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
