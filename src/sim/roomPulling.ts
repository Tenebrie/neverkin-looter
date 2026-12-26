// Brings the rooms of a dungeon closer together, once each has its place. Columns and rows of the coarse grid are only as
// close as their largest rooms allow, which leaves long passages beside a room that takes several places.
//
// Rooms are a tree: without the passages between two of them, there are two groups. So everything on one side of those
// passages can slide towards the other side as one, and only these passages change. It stops at the first thing in the
// way, so what was apart stays apart. Every slide makes a passage shorter and none longer, so this ends.

import { PASSAGE } from './passageRoutes.ts';
import type { Cell, Door } from './roomPlan.ts';
import type { Axis, Spacing } from './roomSpacing.ts';
import { getAxis, listCorners, placeDoors } from './roomSpacing.ts';
import type { RoomLink, WalkedRoom } from './roomWalk.ts';

/** How many cells are between two rooms at least, as between neighbours on the coarse grid. */
const ROOM_GAP = 4;
/**
 * How far apart the doors of a passage may stay, in cells along it. Pulling at shorter ones too would leave hardly any
 * bends, and one could see from room to room.
 */
const USUAL = 10;
/** How many cells are between a passage and anything else at least. */
const WALL = 1;

/** A rectangle of floor and walls. */
interface Block {
    isRoom: boolean;
    /** Its first cell, and the one past the last. */
    start: Cell;
    end: Cell;
}

/** All passages between two rooms, and the rooms that are only reached through them. */
interface Joint {
    links: readonly RoomLink[];
    behind: ReadonlySet<WalkedRoom>;
}

/** How many cells are between two blocks along an axis. Less than 0 where they are beside each other. */
const getGap = (axis: Axis, a: Block, b: Block) =>
    Math.max(b.start[axis] - a.end[axis], a.start[axis] - b.end[axis]);
const getLeastGap = (a: Block, b: Block) => (a.isRoom && b.isRoom ? ROOM_GAP : WALL);
const isApart = (a: Block, b: Block) =>
    Math.max(getGap('column', a, b), getGap('row', a, b)) >= getLeastGap(a, b);

function listJoints(links: readonly RoomLink[]): Joint[] {
    const byRoom = Map.groupBy(links, ({ b }) => b);
    const listBehind = (room: WalkedRoom): WalkedRoom[] => [
        room,
        ...[...byRoom].flatMap(([next, [link]]) => (link?.a === room ? listBehind(next) : [])),
    ];
    return [...byRoom].map(([room, own]) => ({ links: own, behind: new Set(listBehind(room)) }));
}

/** The straight parts of a passage. */
function listParts(from: Door, to: Door, bend: number): Block[] {
    const corners = listCorners(from, to, bend);
    return corners.slice(1).map((corner, index) => {
        const last = corners[index] ?? corner;
        const [columns, rows] = [
            [last.column, corner.column],
            [last.row, corner.row],
        ] as const;
        return {
            isRoom: false,
            start: { column: Math.min(...columns), row: Math.min(...rows) },
            end: { column: Math.max(...columns) + PASSAGE, row: Math.max(...rows) + PASSAGE },
        };
    });
}

/** How far some blocks can slide before they are too close to others. */
function findLimit(moved: readonly Block[], others: readonly Block[], axis: Axis, sign: number) {
    const across = axis === 'column' ? 'row' : 'column';
    let limit = Infinity;
    for (const one of moved)
        for (const other of others) {
            const least = getLeastGap(one, other);
            if (getGap(across, one, other) >= least) continue;
            const ahead =
                sign > 0 ? other.start[axis] - one.end[axis] : one.start[axis] - other.end[axis];
            // Otherwise it is behind, and only gets further away.
            if (ahead >= least) limit = Math.min(limit, ahead - least);
        }
    return limit;
}

/** The same rooms and passages, closer together where passages are long. */
export function pullRooms(links: readonly RoomLink[], spacing: Spacing): Spacing {
    const rooms = new Map([...spacing.rooms].map(([key, room]) => [key, { ...room }]));
    const bends = new Map(spacing.bends);
    const joints = listJoints(links);

    const getRoomBlock = (key: WalkedRoom): Block => {
        const { column = 0, row = 0 } = rooms.get(key) ?? {};
        const { columns, rows } = key.room;
        return {
            isRoom: true,
            start: { column, row },
            end: { column: column + columns, row: row + rows.length },
        };
    };
    const getParts = (link: RoomLink, bend = bends.get(link) ?? 0) => {
        const { from, to } = placeDoors(link, rooms);
        return listParts(from, to, bend);
    };
    /** Finds bends for passages between two rooms, away from everything else and from each other. */
    function findBends(
        [link, ...others]: readonly RoomLink[],
        taken: readonly Block[],
    ): [RoomLink, number][] | undefined {
        if (!link) return [];
        const { from, to } = placeDoors(link, rooms);
        const axis = getAxis(from);
        const [first, last] = [from[axis], to[axis]].sort((a, b) => a - b);
        // With a wall to both rooms, and closest to the middle first.
        const least = (first ?? 0) + 1 + WALL;
        const most = (last ?? 0) - WALL - PASSAGE;
        const middle = (least + most) / 2;
        const choices = Array.from({ length: most - least + 1 }, (_, index) => least + index).sort(
            (a, b) => Math.abs(a - middle) - Math.abs(b - middle),
        );
        for (const bend of choices) {
            const parts = getParts(link, bend);
            if (!parts.every((part) => taken.every((other) => isApart(part, other)))) continue;
            const rest = findBends(others, [...taken, ...parts]);
            if (rest) return [[link, bend], ...rest];
        }
        return undefined;
    }

    /**
     * Slides all that is behind some passages along an axis until they are short enough or something is in the way, and says
     * whether it moved.
     */
    function slide({ links: own, behind }: Joint, axis: Axis): boolean {
        const [link] = own;
        if (!link) return false;
        const { from, to } = placeDoors(link, rooms);
        const away = from[axis] - to[axis];
        const isAlong = getAxis(from) === axis;
        const length = Math.abs(from.column - to.column) + Math.abs(from.row - to.row);
        const wanted = Math.min(Math.abs(away) - (isAlong ? ROOM_GAP + 1 : 0), length - USUAL);
        if (wanted <= 0) return false;

        const sign = Math.sign(away);
        const inner = links.filter((one) => !own.includes(one) && behind.has(one.b));
        const outer = links.filter((one) => !behind.has(one.b));
        const keys = [...rooms.keys()];
        const moved = [
            ...keys.filter((key) => behind.has(key)).map(getRoomBlock),
            ...inner.flatMap((one) => getParts(one)),
        ];
        const others = [
            ...keys.filter((key) => !behind.has(key)).map(getRoomBlock),
            ...outer.flatMap((one) => getParts(one)),
        ];
        const move = (by: number) => {
            for (const [key, room] of rooms) if (behind.has(key)) room[axis] += by;
            for (const one of inner)
                if (getAxis(one.doorA) === axis) bends.set(one, (bends.get(one) ?? 0) + by);
        };
        /** All but the two rooms that these passages join. */
        const listTaken = () => [
            ...keys.filter((key) => key !== link.a && key !== link.b).map(getRoomBlock),
            ...[...inner, ...outer].flatMap((one) => getParts(one)),
        ];
        const limit = Math.min(wanted, findLimit(moved, others, axis, sign));
        for (let by = limit; by > 0; by--) {
            move(sign * by);
            const found = findBends(own, listTaken());
            if (found) {
                for (const [one, bend] of found) bends.set(one, bend);
                return true;
            }
            move(-sign * by);
        }
        return false;
    }

    for (let isMoving = true; isMoving;) {
        isMoving = false;
        for (const joint of joints)
            for (const axis of ['column', 'row'] as const) if (slide(joint, axis)) isMoving = true;
    }
    return { rooms, bends };
}
