import type { RolledFor, RoomShape } from './rolledRooms.ts';
import type { Use, Way } from './passageRoutes.ts';
import { findWay, PASSAGE } from './passageRoutes.ts';
import type { Prop } from './entities.ts';
import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import type { Cell, Door, PlacedPiece, Purpose, RoomPlan } from './roomPlan.ts';
import { SIDES, sketchRoom } from './roomPlan.ts';
import type { SpacedRoom } from './roomSpacing.ts';
import { pullRooms } from './roomPulling.ts';
import { digWays, MARGIN, spaceRooms } from './roomSpacing.ts';
import type { WalkOptions } from './roomWalk.ts';
import { walkRooms } from './roomWalk.ts';
import type { Vec2 } from './world.ts';

/** A floor plan made of square cells. Plain data, so it can be sent to clients. */
export interface Dungeon {
    /** The world position of the first cell's corner. */
    origin: Vec2;
    /** The length of a cell's side. */
    cell: number;
    /**
     * One character per cell: `.` is floor, `o` is floor with a pillar on it, and `x` is floor under something large. It
     * is in the way with its `PropDef.solid` if that leaves room beside it, and with the whole cell otherwise. `~` is water, which nobody can walk or leap over, though everyone sees and shoots
     * over it, and `,` is water under something that comes out of it, where no railing runs. Anything else is solid.
     */
    rows: readonly string[];
    entrance: Vec2;
}

/** Far enough from the town that nothing in one can reach the other. */
export const DUNGEON_ORIGIN: Readonly<Vec2> = { x: 1000, y: 1000 };

export interface DungeonOptions extends WalkOptions {
    cell: number;
    /** How many passages there are at most that let one skip a few rooms. None if missing. */
    loops?: number;
    /** See `RoomPiece.perPlayer`. One if missing. */
    players?: number;
}

export interface DungeonRoom {
    role: RolledFor;
    /** The shape it was rolled in, or its drawing. */
    from: RoomShape | RoomPlan;
    /** The middle of it, which may be in a wall. Its size is without the outer walls. */
    center: Vec2;
    width: number;
    height: number;
    /** Where groups of monsters stand, the main one first. A quiet room has none. */
    groups: readonly Vec2[];
    pillars: readonly Vec2[];
    clutter: readonly Vec2[];
    /** What its drawing names, which stands on cells of its own. */
    props: readonly Prop[];
    /** Where the players arrive, the boss lives or the chest of a side room is. */
    purpose?: Vec2;
}

/** The way from one room to another. Two rooms can have several side by side, if both have doors for that. */
export interface Passage {
    /** Whether it is part of the path to the end, only leads to a side room, or skips some of the path. */
    role: 'path' | 'branch' | 'loop';
    /** The middle of where it leaves the room closer to the entrance. */
    mouth: Vec2;
    /** Which way it goes from there, with a length of 1. */
    direction: Vec2;
    /** Along its middle, a cell apart, leaving out the doorways at both ends. */
    points: Vec2[];
}

export interface DungeonPlan {
    dungeon: Dungeon;
    /** Those of the path first, in the order in which one gets there. */
    rooms: DungeonRoom[];
    /** First one to every room but the first, in the order of those. */
    passages: Passage[];
}

/** How many rooms further on a loop leads. */
const SKIPS = [2, 3, 4];
/** How much a loop takes at most, in cells, where a bend counts as two. Longer ones are no shortcut. */
const LONGEST_LOOP = 24;
/**
 * How long a passage to the next room is at most, and any part of a loop without a bend, in cells, so that nobody walks for
 * long without anything to see.
 */
export const LONGEST_PASSAGE = 14;
/** How many layouts are tried for that. Rooms that never come close enough get the best of them. */
const LAYOUTS = 12;

/** The longest part of a way without a bend, in cells. */
export function measureStraight(way: readonly Cell[]): number {
    let [longest, across, down] = [0, 0, 0];
    for (const [index, { column, row }] of way.entries()) {
        const last = way[index - 1];
        across = last?.row === row ? across + 1 : 1;
        down = last?.column === column ? down + 1 : 1;
        longest = Math.max(longest, across, down);
    }
    return longest;
}

const toWorld = (cell: number, column: number, row: number): Vec2 => ({
    x: DUNGEON_ORIGIN.x + column * cell,
    y: DUNGEON_ORIGIN.y + row * cell,
});

/** Where everything of a room is in the world, once it has its place. */
function describeRoom(
    { room, from, column, row }: Pick<SpacedRoom, 'room' | 'from' | keyof Cell>,
    role: DungeonRoom['role'],
    cell: number,
    /** `end` is where the dungeon does. */
    { end, players = 1 }: { end: Vec2 | undefined; players?: number | undefined },
): DungeonRoom {
    const spotOf = (one: Cell) => toWorld(cell, column + one.column + 0.5, row + one.row + 0.5);
    const placeProps = (piece: PlacedPiece): Prop[] => {
        const position = toWorld(
            cell,
            column + piece.column + piece.columns / 2,
            row + piece.row + piece.rows / 2,
        );
        const towardsEnd = end ? Math.atan2(end.x - position.x, end.y - position.y) : 0;
        const turn = piece.turn === 'end' ? towardsEnd : piece.turn;
        return [piece.prop, ...(piece.perPlayer ?? []).slice(0, players)].map((kind) => ({
            ...{ kind, position },
            ...(turn !== undefined && { turn }),
            ...(piece.scale !== undefined && { scale: piece.scale }),
        }));
    };
    const { purpose } = room;
    // A room with a chest can be on the way as well, and has none there.
    const isUsed = purpose && (purpose.is !== 'chest' || role === 'branch');
    return {
        role,
        from,
        center: toWorld(cell, column + room.columns / 2, row + room.rows.length / 2),
        width: (room.columns - 2) * cell,
        height: (room.rows.length - 2) * cell,
        groups: room.groups.map(spotOf),
        pillars: room.pillars.map(spotOf),
        clutter: room.clutter.map(spotOf),
        props: room.pieces.flatMap(placeProps),
        ...(isUsed && { purpose: spotOf(purpose) }),
    };
}

const ROLE_FOR = {
    arrival: 'start',
    chest: 'branch',
    boss: 'end',
} as const satisfies Record<Purpose['is'], DungeonRoom['role']>;

/**
 * A dungeon of one drawn room, for trying it out, with all of its doors shut. It lies in a square of `space` cells, `at` a
 * place in it, so that nothing moves in the world as the drawing grows. What is wrong with the drawing is left out.
 * Undefined if nobody could stand in it.
 */
export function carveRoom(
    plan: RoomPlan,
    at: Cell,
    { cell, space, players }: { cell: number; space: number; players?: number },
): DungeonPlan | undefined {
    const room = sketchRoom(plan);
    const [door] = room?.doors ?? [];
    const floor = room?.rows.flatMap((line, row) => {
        const column = line.indexOf('.');
        return column < 0 ? [] : [{ column, row }];
    })[0];
    if (!room || !floor) return undefined;
    const [column, row] = [at.column + MARGIN, at.row + MARGIN];
    const side = space + 2 * MARGIN;
    const rows = Array.from({ length: side }, (_, y) =>
        Array.from({ length: side }, (_, x) => room.rows[y - row]?.[x - column] ?? '#').join(''),
    );
    const inside = door && {
        column: door.column - SIDES[door.side].x,
        row: door.row - SIDES[door.side].y,
    };
    const entrance = room.purpose?.is === 'arrival' ? room.purpose : (inside ?? floor);
    const role = room.purpose ? ROLE_FOR[room.purpose.is] : 'path';
    return {
        dungeon: {
            origin: { ...DUNGEON_ORIGIN },
            ...{ cell, rows },
            entrance: toWorld(cell, column + entrance.column + 0.5, row + entrance.row + 0.5),
        },
        rooms: [
            describeRoom({ room, from: plan, column, row }, role, cell, {
                // Nobody knows where the rest would be.
                end: undefined,
                players,
            }),
        ],
        passages: [],
    };
}

/** Chooses rooms and gives them their places, so that no passage between them is too long. */
function layOut(rng: Rng, options: WalkOptions): ReturnType<typeof digWays> {
    let best: { dug: ReturnType<typeof digWays>; longest: number } | undefined;
    for (let tried = 0; tried < LAYOUTS || !best; tried++) {
        const { rooms, links } = walkRooms(rng, options);
        const dug = digWays(links, pullRooms(links, spaceRooms(rooms, links)));
        const longest = Math.max(0, ...dug.passages.map(({ way }) => way.length));
        if (longest <= LONGEST_PASSAGE) return dug;
        if (!best || longest < best.longest) best = { dug, longest };
    }
    return best.dug;
}

/**
 * Chooses rooms that lead to each other, gives them their places, and digs the passages between them, so everything can be
 * reached. Then adds a few loops, where there is a short way for one.
 */
export function carveDungeon(rng: Rng, options: DungeonOptions): DungeonPlan {
    const { cell, loops = 0, players } = options;
    const { rooms: placed, passages: planned, size } = layOut(rng, options);

    const grid = Array.from({ length: size.rows }, () =>
        Array.from({ length: size.columns }, (): { value: string; use: Use } => ({
            value: '#',
            use: 'rock',
        })),
    );
    for (const { room, column, row } of placed)
        for (const [y, line] of room.rows.entries())
            for (const [x, value] of [...line].entries()) {
                const spot = grid[row + y]?.[column + x];
                if (spot) Object.assign(spot, { value, use: 'room' });
            }
    const dig = (way: Way) => {
        for (const { column, row } of way)
            for (let y = 0; y < PASSAGE; y++)
                for (let x = 0; x < PASSAGE; x++) {
                    const spot = grid[row + y]?.[column + x];
                    if (spot) Object.assign(spot, { value: '.', use: 'passage' });
                }
    };

    /** Digs a way that leads from outside one doorway to outside the other, and both doorways. */
    const addPassage = (role: Passage['role'], from: Door, to: Door, way: Way): Passage => {
        dig(way);
        for (const { side, column, row } of [from, to])
            for (const step of [0, 1]) {
                const isAcross = SIDES[side].x === 0;
                const spot = grid[row + (isAcross ? 0 : step)]?.[column + (isAcross ? step : 0)];
                if (spot) Object.assign(spot, { value: '.', use: 'passage' });
            }
        const { x, y } = SIDES[from.side];
        return {
            role,
            // On the inner side of the wall.
            mouth: toWorld(
                cell,
                from.column + (x === 0 ? 1 : Number(x < 0)),
                from.row + (y === 0 ? 1 : Number(y < 0)),
            ),
            direction: { x, y },
            points: way.map(({ column, row }) => toWorld(cell, column + 1, row + 1)),
        };
    };

    const passages = planned.map(({ role, from, to, way }) => addPassage(role, from, to, way));

    // Loops may start at any door for the main path that is still shut, but never lead to the boss.
    const isShut = (door: Door) => grid[door.row]?.[door.column]?.value === '#';
    const doorsOf = ({ room, column, row }: SpacedRoom) =>
        room.doors
            .filter(({ mark }) => mark !== 'side')
            .map((door) => ({ ...door, column: door.column + column, row: door.row + row }))
            .filter(isShut);
    const path = placed.filter(({ role }) => role === 'start' || role === 'path');
    const pairs = path
        .flatMap((from, index) =>
            SKIPS.flatMap((skip) => {
                const to = path[index + skip];
                return to ? [{ from, to, order: getNextFloat(rng) }] : [];
            }),
        )
        .sort((a, b) => a.order - b.order);
    const joined = new Set<SpacedRoom>();
    for (const { from, to } of pairs) {
        if (joined.size >= loops * 2) break;
        // Two loops at one room would make a way past most of the rift.
        if (joined.has(from) || joined.has(to)) continue;
        const found = findWay(
            ({ column, row }) => grid[row]?.[column]?.use,
            doorsOf(from),
            doorsOf(to),
            LONGEST_LOOP,
        );
        if (!found || measureStraight(found.way) > LONGEST_PASSAGE) continue;
        passages.push(addPassage('loop', found.from, found.to, found.way));
        joined.add(from).add(to);
    }

    const last = placed.find(({ role }) => role === 'end');
    const purpose = last?.room.purpose;
    const end =
        last && purpose
            ? toWorld(cell, last.column + purpose.column + 0.5, last.row + purpose.row + 0.5)
            : undefined;
    const rooms = placed.map((one) => describeRoom(one, one.role, cell, { end, players }));
    return {
        dungeon: {
            origin: { ...DUNGEON_ORIGIN },
            cell,
            rows: grid.map((line) => line.map(({ value }) => value).join('')),
            entrance: rooms[0]?.purpose ?? toWorld(cell, 0, 0),
        },
        rooms,
        passages,
    };
}

/** Where a place on the drawing area is in the world that `carveRoom` makes of it. In cells, with fractions. */
export const getCarvedPosition = (cell: number, { x, y }: Vec2): Vec2 =>
    toWorld(cell, x + MARGIN, y + MARGIN);

/** The other way round, for a place in that world. */
export const getDrawnPosition = (cell: number, { x, y }: Vec2): Vec2 => ({
    x: (x - DUNGEON_ORIGIN.x) / cell - MARGIN,
    y: (y - DUNGEON_ORIGIN.y) / cell - MARGIN,
});

/** What a cell of `Dungeon.rows` may be, other than wall. Renderers know these by their types alone. */
export type GroundCell = '.' | 'o' | 'x';
export type WaterCell = '~' | ',';
const GROUND_CELLS: Readonly<Record<GroundCell, true>> = { '.': true, o: true, x: true };
const WATER_CELLS: Readonly<Record<WaterCell, true>> = { '~': true, ',': true };

/** Whether a cell of `Dungeon.rows` is floor, whatever stands on it, rather than wall or water. */
export const isGround = (value: string | undefined): boolean =>
    value !== undefined && Object.hasOwn(GROUND_CELLS, value);

/** Whether a cell of `Dungeon.rows` is water, whatever comes out of it. */
export const isWater = (value: string | undefined): boolean =>
    value !== undefined && Object.hasOwn(WATER_CELLS, value);

/** Whether a cell of `Dungeon.rows` is wall, which stops everything, also what flies. */
export const isWall = (value: string | undefined): boolean => !isGround(value) && !isWater(value);

export function isInside({ origin, cell, rows }: Dungeon, { x, y }: Vec2): boolean {
    const width = (rows[0]?.length ?? 0) * cell;
    return (
        x >= origin.x && y >= origin.y && x < origin.x + width && y < origin.y + rows.length * cell
    );
}

/** Whether there is floor without a pillar. */
export function isOpen({ origin, cell, rows }: Dungeon, { x, y }: Vec2): boolean {
    return rows[Math.floor((y - origin.y) / cell)]?.[Math.floor((x - origin.x) / cell)] === '.';
}

/** How closely to look for walls along a line. */
const LOOK_STEP = 0.25;

/** Whether a body of this radius could walk from one place to the other in a straight line. */
export function hasStraightWay(dungeon: Dungeon, from: Vec2, to: Vec2, radius: number): boolean {
    const [x, y] = [to.x - from.x, to.y - from.y];
    const distance = Math.hypot(x, y);
    if (distance === 0) return isOpen(dungeon, to);
    const steps = Math.ceil(distance / LOOK_STEP);
    for (let step = 0; step <= steps; step++)
        for (const side of [-radius, 0, radius]) {
            const spot = {
                x: from.x + (x * step) / steps - (y / distance) * side,
                y: from.y + (y * step) / steps + (x / distance) * side,
            };
            if (!isOpen(dungeon, spot)) return false;
        }
    return true;
}
