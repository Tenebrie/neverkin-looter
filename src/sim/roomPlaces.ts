// A dungeon is laid out on a coarse grid of places before anything has a size. A room takes as many of them as its doors
// need, so that each door faces a place of its own, and can lead to a neighbour of its own.

import type { Door, DoorMark, Room, Side } from './roomPlan.ts';
import { SIDES } from './roomPlan.ts';

/** On the coarse grid. */
export interface Place {
    x: number;
    y: number;
}

/** What a room takes of the coarse grid, from its first place at the top left. */
export interface PlaceArea extends Place {
    columns: number;
    rows: number;
}

/** A door as the coarse grid sees it. */
export interface PlacedDoor {
    side: Side;
    mark: DoorMark;
    /** Which of the places along that side it is at, from the top or left. */
    at: number;
}

/** How many places a room takes, and where its doors are. There is never more than one at a side of a place. */
export interface Footprint {
    columns: number;
    rows: number;
    /** In the order of `Room.doors`. */
    doors: readonly PlacedDoor[];
}

/** That of every rolled room, which can so be planned with before it is rolled. Its doors are in their usual order. */
export const ROLLED_FOOTPRINT: Footprint = {
    ...{ columns: 1, rows: 1 },
    doors: (['top', 'left', 'right', 'bottom'] as const).map((side) => ({
        ...{ side, mark: 'any', at: 0 },
    })),
};

const isAcross = (side: Side) => SIDES[side].x === 0;

/** Where a door is along its side, in cells. */
export const getAlong = ({ side, column, row }: Door): number => (isAcross(side) ? column : row);

/** Which of so many places each door of one side is at: the closest, as far as the others leave it one. */
function spreadDoors(starts: readonly number[], places: number, length: number): number[] {
    let next = 0;
    return starts.map((start, index) => {
        // The middle of a door is one cell from where it starts.
        const closest = Math.floor(((start + 1) / length) * places);
        const last = places - (starts.length - index);
        const at = Math.max(next, Math.min(last, closest));
        next = at + 1;
        return at;
    });
}

export function getFootprint({ doors, columns: width, rows: { length: height } }: Room): Footprint {
    const listAt = (side: Side) => doors.filter((door) => door.side === side);
    const countMost = (...sides: readonly Side[]) =>
        Math.max(1, ...sides.map((side) => listAt(side).length));
    const [columns, rows] = [countMost('top', 'bottom'), countMost('left', 'right')];
    const spots = new Map<Door, number>();
    for (const side of Object.keys(SIDES) as Side[]) {
        const own = listAt(side);
        const [places, length] = isAcross(side) ? [columns, width] : [rows, height];
        const spread = spreadDoors(own.map(getAlong), places, length);
        for (const [index, door] of own.entries()) spots.set(door, spread[index] ?? 0);
    }
    return {
        ...{ columns, rows },
        doors: doors.map((door) => ({
            ...{ side: door.side, mark: door.mark, at: spots.get(door) ?? 0 },
        })),
    };
}

/** The place inside of a room that one of its doors is at, from the first place of the room. */
function getOwnPlace({ columns, rows }: Footprint, { side, at }: PlacedDoor): Place {
    if (isAcross(side)) return { x: at, y: side === 'top' ? 0 : rows - 1 };
    return { x: side === 'left' ? 0 : columns - 1, y: at };
}

/** The place outside of a room that one of its doors faces. */
export function getFacedPlace(room: Footprint & Place, door: PlacedDoor): Place {
    const own = getOwnPlace(room, door);
    const { x, y } = SIDES[door.side];
    return { x: room.x + own.x + x, y: room.y + own.y + y };
}

/** Where a room is that has this door of it at this place. */
export function placeByDoor(footprint: Footprint, door: PlacedDoor, { x, y }: Place): PlaceArea {
    const own = getOwnPlace(footprint, door);
    const { columns, rows } = footprint;
    return { x: x - own.x, y: y - own.y, columns, rows };
}

export const isSharing = (a: PlaceArea, b: PlaceArea): boolean =>
    a.x < b.x + b.columns && b.x < a.x + a.columns && a.y < b.y + b.rows && b.y < a.y + a.rows;
