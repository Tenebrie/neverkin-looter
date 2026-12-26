// Gives rooms that have their places on the coarse grid their places in cells, and their passages a way. `roomPulling.ts`
// then brings them closer together.
//
// Every column and row of the grid is as wide as its rooms need, and rooms only move within theirs, so no two overlap.
// Passages bend in the gaps between, which are never in a room: a passage only leaves the column or row of one of its two
// rooms where the other one is beside it.

import type { Way } from './passageRoutes.ts';
import { getOutside, PASSAGE } from './passageRoutes.ts';
import { getAlong } from './roomPlaces.ts';
import type { Cell, Door } from './roomPlan.ts';
import { SIDES } from './roomPlan.ts';
import type { RoomLink, WalkedRoom } from './roomWalk.ts';

/** How much solid ground is around everything. */
export const MARGIN = 4;
/** What a passage takes in a gap, with a wall beside it. */
const TRACK = PASSAGE + 1;
/** How often rooms are moved closer to each other within what space they have. */
const ROUNDS = 4;
/** What a passage with a bend costs, in cells, when rooms look for a place. */
const BEND_COST = 2;

/** A room in its place, by its first cell. */
export type SpacedRoom = WalkedRoom & Cell;

export interface SpacedPassage {
    role: RoomLink['role'];
    /** Where they are among all rooms. */
    from: Door;
    to: Door;
    /** From outside of one doorway to outside of the other. */
    way: Way;
}

/** Where everything is: rooms by their first cell, and passages by where they bend. */
export interface Spacing {
    rooms: ReadonlyMap<WalkedRoom, SpacedRoom>;
    /** The first cell of the part between both bends of a passage, along the way that it goes. */
    bends: ReadonlyMap<RoomLink, number>;
}

export type Axis = 'column' | 'row';

/** What a room takes of the columns, or of the rows: how many from which one on, and how many cells. */
const getSpan = (axis: Axis, { x, y, columns, rows, room }: WalkedRoom) =>
    axis === 'column'
        ? { first: x, count: columns, size: room.columns }
        : { first: y, count: rows, size: room.rows.length };

/** The one along which a passage leaves a door. */
export const getAxis = ({ side }: Door): Axis => (SIDES[side].x !== 0 ? 'column' : 'row');

interface Lanes {
    /** Where one of them begins. */
    getStart: (index: number) => number;
    /** Where one of them ends, which is where the gap after it begins. */
    getEnd: (index: number) => number;
    end: number;
}

/** Where columns or rows of the coarse grid begin, with as many passages beside each other in each gap as it needs. */
function spreadLanes(
    spans: readonly ReturnType<typeof getSpan>[],
    getTracks: (gap: number) => number,
): Lanes {
    const first = Math.min(...spans.map((span) => span.first));
    const count = Math.max(...spans.map((span) => span.first + span.count)) - first;
    const sizes = Array.from({ length: count }, () => 0);
    const getGap = (index: number) => 1 + TRACK * getTracks(first + index);
    // Those that take the fewest first, as they leave the least choice.
    for (const span of [...spans].sort((a, b) => a.count - b.count)) {
        const at = span.first - first;
        let missing = span.size;
        for (let index = at; index < at + span.count; index++)
            missing -= (sizes[index] ?? 0) + (index > at ? getGap(index - 1) : 0);
        for (let left = span.count; left > 0 && missing > 0; left--) {
            const share = Math.ceil(missing / left);
            const index = at + span.count - left;
            sizes[index] = (sizes[index] ?? 0) + share;
            missing -= share;
        }
    }
    const starts: number[] = [];
    let start = MARGIN;
    for (const [index, size] of sizes.entries()) {
        starts.push(start);
        start += size + getGap(index);
    }
    const getStart = (index: number) => starts[index - first] ?? 0;
    const getEnd = (index: number) => getStart(index) + (sizes[index - first] ?? 0);
    return { getStart, getEnd, end: getEnd(first + count - 1) };
}

const placeDoor = (door: Door, { column, row } = { column: 0, row: 0 }): Door => ({
    ...door,
    column: door.column + column,
    row: door.row + row,
});

/** Both doors of a passage, where they are among all rooms. */
export const placeDoors = ({ a, b, doorA, doorB }: RoomLink, rooms: Spacing['rooms']) => ({
    from: placeDoor(doorA, rooms.get(a)),
    to: placeDoor(doorB, rooms.get(b)),
});

/** Where a passage begins, bends twice and ends, each as the first cell. */
export function listCorners(from: Door, to: Door, bend: number): [Cell, Cell, Cell, Cell] {
    const [start, end] = [getOutside(from), getOutside(to)];
    const axis = getAxis(from);
    return [start, { ...start, [axis]: bend }, { ...end, [axis]: bend }, end];
}

/** A passage across a gap, from the door before it to the one after it, each by where it is along the gap. */
interface Crossing {
    link: RoomLink;
    from: number;
    to: number;
}

/**
 * Which way through their gap each of these passages takes, from the first lane on, and how many the gap needs. They come
 * in the order in which they lie along the gap, which is the same at both of its sides. So only those can be in each
 * other's way that bend in the same direction, and each of them passes the last one on the outside.
 */
function assignTracks(crossings: readonly Crossing[]) {
    const levels = crossings.map(() => 0);
    const isUp = ({ from, to }: Crossing) => to < from;
    for (const [index, one] of crossings.entries())
        for (const [before, other] of crossings.slice(0, index).entries()) {
            if (isUp(one) !== isUp(other)) continue;
            const isApart = Math.min(one.from, one.to) - Math.max(other.from, other.to) >= TRACK;
            if (!isApart) levels[index] = Math.max(levels[index] ?? 0, (levels[before] ?? 0) + 1);
        }
    const needed = Math.max(0, ...levels) + 1;
    return {
        needed,
        /** With so many in the gap. */
        getTrack: (index: number, tracks: number): number => {
            const [level = 0, one] = [levels[index], crossings[index]];
            return one && isUp(one) ? level : tracks - 1 - level;
        },
    };
}

/** A line of cells from one to another in the same column or row, without the first. */
function stepTo(from: Cell, to: Cell): Cell[] {
    const [x, y] = [to.column - from.column, to.row - from.row];
    const steps = Math.max(Math.abs(x), Math.abs(y));
    return Array.from({ length: steps }, (_, step) => ({
        column: from.column + (x * (step + 1)) / steps,
        row: from.row + (y * (step + 1)) / steps,
    }));
}

/** Moves rooms within their columns and rows, as close to their neighbours as they get. */
function placeRooms(
    rooms: readonly WalkedRoom[],
    links: readonly RoomLink[],
    lanes: Readonly<Record<Axis, Lanes>>,
): Map<WalkedRoom, SpacedRoom> {
    const getSpace = (axis: Axis, one: WalkedRoom) => {
        const { first, count, size } = getSpan(axis, one);
        const start = lanes[axis].getStart(first);
        return { start, most: lanes[axis].getEnd(first + count - 1) - start - size };
    };
    const placed = new Map(
        rooms.map((one): [WalkedRoom, SpacedRoom] => {
            const [column, row] = (['column', 'row'] as const).map((axis) => {
                const { start, most } = getSpace(axis, one);
                return start + Math.floor(most / 2);
            });
            return [one, { ...one, column: column ?? 0, row: row ?? 0 }];
        }),
    );
    const costOf = (axis: Axis, { a, b, doorA, doorB }: RoomLink) => {
        const [placeA, placeB] = [placed.get(a), placed.get(b)];
        if (!placeA || !placeB) return 0;
        const away = Math.abs(placeA[axis] + doorA[axis] - placeB[axis] - doorB[axis]);
        const isAlong = getAxis(doorA) === axis;
        return away + (isAlong || away === 0 ? 0 : BEND_COST);
    };
    const linksOf = new Map(
        rooms.map((one) => [one, links.filter(({ a, b }) => a === one || b === one)]),
    );
    for (let round = 0; round < ROUNDS; round++)
        for (const [one, spaced] of placed)
            for (const axis of ['column', 'row'] as const) {
                const own = linksOf.get(one) ?? [];
                const { start, most } = getSpace(axis, one);
                const measure = (at: number) => {
                    spaced[axis] = at;
                    return own.reduce((sum, link) => sum + costOf(axis, link), 0);
                };
                let best = spaced[axis];
                let least = measure(best);
                for (let at = start; at <= start + most; at++) {
                    const cost = measure(at);
                    if (cost >= least) continue;
                    least = cost;
                    best = at;
                }
                spaced[axis] = best;
            }
    return placed;
}

/** Puts every room in its place, and digs nothing yet. */
export function spaceRooms(rooms: readonly WalkedRoom[], links: readonly RoomLink[]): Spacing {
    /** How many passages lie beside each other in each gap. It only ever grows, up to all that cross it. */
    const tracks = { column: new Map<number, number>(), row: new Map<number, number>() };
    const getTracks = (axis: Axis) => (gap: number) => tracks[axis].get(gap) ?? 1;
    const spread = (axis: Axis) =>
        spreadLanes(
            rooms.map((one) => getSpan(axis, one)),
            getTracks(axis),
        );
    for (;;) {
        const lanes = { column: spread('column'), row: spread('row') };
        const placed = placeRooms(rooms, links, lanes);
        const bends = new Map<RoomLink, number>();
        let isTooNarrow = false;
        for (const axis of ['column', 'row'] as const) {
            const crossing = links.filter(({ doorA }) => getAxis(doorA) === axis);
            const byGap = Map.groupBy(crossing, ({ a, b }) => {
                const [one, other] = [getSpan(axis, a), getSpan(axis, b)];
                return Math.max(one.first, other.first) - 1;
            });
            for (const [gap, some] of byGap) {
                const crossings = some
                    .map((link): Crossing => {
                        const { from, to } = placeDoors(link, placed);
                        const isOnward = getSpan(axis, link.a).first <= gap;
                        const [first, second] = isOnward ? [from, to] : [to, from];
                        return { link, from: getAlong(first), to: getAlong(second) };
                    })
                    .sort((one, other) => one.from - other.from);
                const { needed, getTrack } = assignTracks(crossings);
                const has = getTracks(axis)(gap);
                if (needed > has) {
                    tracks[axis].set(gap, needed);
                    isTooNarrow = true;
                }
                for (const [index, { link }] of crossings.entries())
                    bends.set(link, lanes[axis].getEnd(gap) + 1 + TRACK * getTrack(index, has));
            }
        }
        if (!isTooNarrow) return { rooms: placed, bends };
    }
}

/** The way of every passage, with everything moved to where the grid of the dungeon begins, and how large that has to be. */
export function digWays(
    links: readonly RoomLink[],
    { rooms, bends }: Spacing,
): { rooms: SpacedRoom[]; passages: SpacedPassage[]; size: { columns: number; rows: number } } {
    const passages = links.map((link): SpacedPassage => {
        const { from, to } = placeDoors(link, rooms);
        const [start, ...corners] = listCorners(from, to, bends.get(link) ?? 0);
        const way: Cell[] = [start];
        for (const corner of corners) way.push(...stepTo(way.at(-1) ?? start, corner));
        return { role: link.role, from, to, way };
    });
    const list = (axis: Axis, size: (room: SpacedRoom) => number) => ({
        starts: [...rooms.values(), ...passages.flatMap(({ way }) => way)].map((one) => one[axis]),
        ends: [
            ...[...rooms.values()].map((room) => room[axis] + size(room)),
            ...passages.flatMap(({ way }) => way.map((cell) => cell[axis] + PASSAGE)),
        ],
    });
    const across = list('column', ({ room }) => room.columns);
    const down = list('row', ({ room }) => room.rows.length);
    const [left, top] = [Math.min(...across.starts) - MARGIN, Math.min(...down.starts) - MARGIN];
    const move = <T extends Cell>(one: T): T => ({
        ...one,
        column: one.column - left,
        row: one.row - top,
    });
    return {
        rooms: [...rooms.values()].map(move),
        passages: passages.map(({ role, from, to, way }) => ({
            ...{ role, from: move(from), to: move(to) },
            way: way.map(move),
        })),
        size: {
            columns: Math.max(...across.ends) - left + MARGIN,
            rows: Math.max(...down.ends) - top + MARGIN,
        },
    };
}
