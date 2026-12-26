import type { RoomShape } from './rolledRooms.ts';
import { rollRoom } from './rolledRooms.ts';
import type { Use, Way } from './passageRoutes.ts';
import { findWay, getOutside, PASSAGE } from './passageRoutes.ts';
import type { Prop } from './entities.ts';
import type { Rng } from './rng.ts';
import { getNextFloat, getRandomInt } from './rng.ts';
import type { Cell, Door, Purpose, Room, RoomPlan, Side } from './roomPlan.ts';
import { listTurnings, SIDES, sketchRoom } from './roomPlan.ts';
import type { Vec2 } from './world.ts';

/** A floor plan made of square cells. Plain data, so it can be sent to clients. */
export interface Dungeon {
    /** The world position of the first cell's corner. */
    origin: Vec2;
    /** The length of a cell's side. */
    cell: number;
    /**
     * One character per cell: `.` is floor, `o` is floor with a pillar on it, and `x` is floor under something large,
     * which nobody can walk through. Anything else is solid.
     */
    rows: readonly string[];
    entrance: Vec2;
}

/** Far enough from the town that nothing in one can reach the other. */
export const DUNGEON_ORIGIN: Readonly<Vec2> = { x: 1000, y: 1000 };

/**
 * A room that a dungeon can have: a drawn one, or one that is rolled in this shape. Twice the weight is twice as
 * likely, where both have doors on the right sides. A drawing for the arrival or the boss is only used for that.
 */
export type RoomChoice = { weight: number } & ({ drawn: RoomPlan } | { rolled: RoomShape });

export interface DungeonOptions {
    cell: number;
    /** How many rooms lead from the entrance to the end, including both. */
    path: number;
    /** How many rooms lie off that path. */
    branches: number;
    /** The smallest and largest side of a rolled box, in cells. */
    room: readonly [number, number];
    /** The side of the last room, in cells, if it is rolled. */
    end: number;
    /** Only boxes if missing. The first and last room are boxes too, unless one is drawn for them. */
    rooms?: readonly RoomChoice[];
    /** How many passages there are at most that let one skip a few rooms. None if missing. */
    loops?: number;
}

export interface DungeonRoom {
    role: 'start' | 'path' | 'branch' | 'end';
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

/** The way from one room to another. */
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
    passages: Passage[];
}

/** How many cells are between the rooms of neighbouring columns and rows at least, for passages to bend. */
const GAP = 4;
/** How much solid ground is around everything. */
const MARGIN = 4;
/** How many rooms without a fight there are at most. */
const MOST_QUIET = 2;
/** How much less likely a drawing is with every time that it was used already. */
const AGAIN = 0.2;
/** How often rooms are moved closer to each other within what space they have. */
const ROUNDS = 4;
/** What a passage with a bend costs, in cells, when rooms look for a place. */
const BEND_COST = 2;
/** How many rooms further on a loop leads. */
const SKIPS = [2, 3, 4];
/** How long a loop is at most, in cells, where a bend counts as two. Longer ones are no shortcut. */
const LONGEST_LOOP = 24;

interface Slot {
    x: number;
    y: number;
    role: DungeonRoom['role'];
    /** The room it was reached from, and through which side of that. */
    from?: { slot: Slot; side: Side };
    /** Those that need a door. */
    sides: Set<Side>;
}

const ONWARD: readonly Side[] = ['right', 'bottom', 'top'];
const ANYWHERE: readonly Side[] = [...ONWARD, 'left'];

/** Turning a drawing and reading it again takes long enough to do it only once. */
const knownTurnings = new WeakMap<RoomPlan, readonly Room[]>();
function getTurnings(plan: RoomPlan): readonly Room[] {
    const known = knownTurnings.get(plan) ?? listTurnings(plan);
    knownTurnings.set(plan, known);
    return known;
}

const isDrawn = (choice: RoomChoice): choice is RoomChoice & { drawn: RoomPlan } =>
    'drawn' in choice;

const USED_FOR = {
    start: ['arrival'],
    path: [undefined, 'chest'],
    branch: ['chest'],
    end: ['boss'],
} satisfies Record<DungeonRoom['role'], (Purpose['is'] | undefined)[]>;

/** The rooms to choose from for this role. */
function listChoices(rooms: readonly RoomChoice[], role: DungeonRoom['role']): RoomChoice[] {
    const uses: readonly (string | undefined)[] = USED_FOR[role];
    const fitting = rooms.filter(
        (choice) => !isDrawn(choice) || uses.includes(getTurnings(choice.drawn)[0]?.purpose?.is),
    );
    if (role === 'path' || role === 'branch') return fitting;
    const drawn = fitting.filter(isDrawn);
    return drawn.length > 0 ? drawn : [{ rolled: 'box', weight: 1 }];
}

const hasDoors = ({ doors }: Room, sides: Iterable<Side>) =>
    [...sides].every((side) => doors.some((door) => door.side === side));

const canHave = (choices: readonly RoomChoice[], sides: Iterable<Side>) =>
    choices.some(
        (choice) =>
            !isDrawn(choice) || getTurnings(choice.drawn).some((room) => hasDoors(room, sides)),
    );

/**
 * What these rooms lack, so that a dungeon of them might not work out. Empty for a set that always does: one with doors
 * on all sides, for the path, and enough doors for the others.
 */
export function listMissingRooms(rooms: readonly RoomChoice[]): string[] {
    const missing = [];
    if (!canHave(listChoices(rooms, 'path'), ANYWHERE))
        missing.push('A room on the way with doors on all four sides');
    // The path can always begin and end to the right, wherever else it might go.
    if (!canHave(listChoices(rooms, 'start'), ['right']))
        missing.push('A room to arrive in with a door on the right');
    if (!canHave(listChoices(rooms, 'end'), ['left']))
        missing.push('A room for the boss with a door on the left');
    for (const side of ANYWHERE)
        if (!canHave(listChoices(rooms, 'branch'), [side]))
            missing.push(`A side room with a door at the ${side}`);
    return missing;
}

const pick = <T>(rng: Rng, list: readonly T[]): T | undefined =>
    list[getRandomInt(rng, 0, list.length - 1)];

/**
 * Where every room is on a coarse grid: a path that never turns back, and side rooms next to it. Each knows which of
 * its sides need a door.
 */
function walk(rng: Rng, { path, branches, rooms = [] }: DungeonOptions): Slot[] {
    const taken = new Set<string>();
    const slots: Slot[] = [];
    const add = (x: number, y: number, role: Slot['role'], from?: Slot['from']): Slot => {
        const slot: Slot = {
            ...{ x, y, role, ...(from && { from }) },
            sides: new Set(from ? [SIDES[from.side].opposite] : []),
        };
        from?.slot.sides.add(from.side);
        taken.add(`${x},${y}`);
        slots.push(slot);
        return slot;
    };
    const next = ({ x, y }: Slot, side: Side) => [x + SIDES[side].x, y + SIDES[side].y] as const;
    const freeNextTo = (slot: Slot, sides: readonly Side[]) =>
        sides.filter((side) => !taken.has(next(slot, side).join()));

    const [starts, ends] = [listChoices(rooms, 'start'), listChoices(rooms, 'end')];
    // Never going left means it can't get stuck.
    let last = add(0, 0, 'start');
    for (let i = 1; i < path; i++) {
        const isEnd = i === path - 1;
        const open = freeNextTo(last, ONWARD).filter(
            (side) =>
                (i > 1 || canHave(starts, [side])) &&
                (!isEnd || canHave(ends, [SIDES[side].opposite])),
        );
        const side = pick(rng, open);
        if (!side) break;
        last = add(...next(last, side), isEnd ? 'end' : 'path', { slot: last, side });
    }
    for (let i = 0; i < branches; i++) {
        const open = slots
            .filter(({ role }) => role === 'path')
            .map((slot) => ({ slot, free: freeNextTo(slot, ANYWHERE) }))
            .filter(({ free }) => free.length > 0);
        const chosen = pick(rng, open);
        const side = chosen && pick(rng, chosen.free);
        if (chosen && side) add(...next(chosen.slot, side), 'branch', { slot: chosen.slot, side });
    }
    return slots;
}

interface ChosenRoom {
    slot: Slot;
    room: Room;
    from: DungeonRoom['from'];
}

/** Picks a room and a way to turn it for every place, with doors where that needs them. */
function chooseRooms(rng: Rng, slots: readonly Slot[], options: DungeonOptions): ChosenRoom[] {
    const { rooms = [{ rolled: 'box', weight: 1 }] } = options;
    const used = new Map<RoomPlan, number>();
    let quiet = 0;
    return slots.map((slot) => {
        const { role, sides } = slot;
        const fitting: { weight: number; take: () => Omit<ChosenRoom, 'slot'> }[] = [];
        for (const choice of listChoices(rooms, role)) {
            if ('rolled' in choice) {
                const { weight, rolled } = choice;
                const take = () => ({ room: rollRoom(rng, rolled, role, options), from: rolled });
                fitting.push({ weight, take });
                continue;
            }
            const { drawn } = choice;
            const turnings = getTurnings(drawn).filter((room) => hasDoors(room, sides));
            const [first] = turnings;
            const isQuiet = role === 'path' && first?.groups.length === 0;
            if (!first || (isQuiet && quiet >= MOST_QUIET)) continue;
            const before = used.get(drawn) ?? 0;
            const take = () => {
                used.set(drawn, before + 1);
                quiet += Number(isQuiet);
                return { room: pick(rng, turnings) ?? first, from: drawn };
            };
            fitting.push({ weight: choice.weight * AGAIN ** before, take });
        }
        let left = getNextFloat(rng) * fitting.reduce((sum, { weight }) => sum + weight, 0);
        const chosen = fitting.find(({ weight }) => (left -= weight) < 0) ?? fitting.at(-1);
        if (!chosen) throw new Error(`No ${role} room has doors at the ${[...sides].join(', ')}`);
        return { slot, ...chosen.take() };
    });
}

/** A room in its place, by its first cell. */
type PlacedRoom = ChosenRoom & Cell;

interface Link {
    a: PlacedRoom;
    b: PlacedRoom;
    /** Both relative to their room. */
    doorA: Door;
    doorB: Door;
}

/** Where columns or rows of the coarse grid begin, each as wide as the largest room in it. */
function spread(sizes: readonly (readonly [index: number, size: number])[]) {
    const indices = sizes.map(([index]) => index);
    const lanes = new Map<number, { start: number; size: number }>();
    let start = MARGIN;
    for (let index = Math.min(...indices); index <= Math.max(...indices); index++) {
        const size = Math.max(0, ...sizes.filter(([at]) => at === index).map(([, one]) => one));
        lanes.set(index, { start, size });
        start += size + GAP;
    }
    return { get: (index: number) => lanes.get(index) ?? { start: 0, size: 0 }, end: start - GAP };
}

/** Puts every room in its place, as close to its neighbours as it gets, and says which doors lead where. */
function arrange(rng: Rng, chosen: readonly ChosenRoom[]) {
    const columns = spread(chosen.map(({ slot, room }) => [slot.x, room.columns]));
    const rows = spread(chosen.map(({ slot, room }) => [slot.y, room.rows.length]));
    /** A room only moves within its own column and row, so no two can overlap. */
    const placed = chosen.map((one) => {
        const [column, row] = [columns.get(one.slot.x), rows.get(one.slot.y)];
        const space = {
            column: column.size - one.room.columns,
            row: row.size - one.room.rows.length,
        };
        return {
            ...one,
            space,
            column: column.start + Math.floor(space.column / 2),
            row: row.start + Math.floor(space.row / 2),
        };
    });
    const links = placed.flatMap((b): Link[] => {
        const { from } = b.slot;
        const a = placed.find(({ slot }) => slot === from?.slot);
        if (!from || !a) return [];
        const doorAt = ({ room }: ChosenRoom, side: Side) =>
            pick(
                rng,
                room.doors.filter((door) => door.side === side),
            );
        const [doorA, doorB] = [doorAt(a, from.side), doorAt(b, SIDES[from.side].opposite)];
        return doorA && doorB ? [{ a, b, doorA, doorB }] : [];
    });
    const costOf = (axis: 'column' | 'row', { a, b, doorA, doorB }: Link) => {
        const away = Math.abs(a[axis] + doorA[axis] - b[axis] - doorB[axis]);
        const isAlong = (SIDES[doorA.side].x === 0) === (axis === 'row');
        return away + (isAlong || away === 0 ? 0 : BEND_COST);
    };
    for (let round = 0; round < ROUNDS; round++)
        for (const one of placed)
            for (const axis of ['column', 'row'] as const) {
                const own = links.filter(({ a, b }) => a === one || b === one);
                const lane = axis === 'column' ? columns.get(one.slot.x) : rows.get(one.slot.y);
                const measure = (at: number) => {
                    one[axis] = at;
                    return own.reduce((sum, link) => sum + costOf(axis, link), 0);
                };
                let best = one[axis];
                let least = measure(best);
                for (let offset = 0; offset <= one.space[axis]; offset++) {
                    const cost = measure(lane.start + offset);
                    if (cost >= least) continue;
                    least = cost;
                    best = lane.start + offset;
                }
                one[axis] = best;
            }
    return {
        placed,
        links,
        columns,
        rows,
        size: { columns: columns.end + MARGIN, rows: rows.end + MARGIN },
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

const toWorld = (cell: number, column: number, row: number): Vec2 => ({
    x: DUNGEON_ORIGIN.x + column * cell,
    y: DUNGEON_ORIGIN.y + row * cell,
});

/** Where everything of a room is in the world, once it has its place. */
function describeRoom(
    { room, from, column, row }: Omit<PlacedRoom, 'slot'>,
    role: DungeonRoom['role'],
    cell: number,
): DungeonRoom {
    const spotOf = (one: Cell) => toWorld(cell, column + one.column + 0.5, row + one.row + 0.5);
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
        props: room.pieces.map((piece) => ({
            kind: piece.prop,
            position: toWorld(
                cell,
                column + piece.column + piece.columns / 2,
                row + piece.row + piece.rows / 2,
            ),
            ...(piece.turn !== undefined && { turn: piece.turn }),
            ...(piece.scale !== undefined && { scale: piece.scale }),
        })),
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
    { cell, space }: { cell: number; space: number },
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
        rooms: [describeRoom({ room, from: plan, column, row }, role, cell)],
        passages: [],
    };
}

/**
 * Lays out rooms on a coarse grid, and joins the doors of each to the room it was reached from, so everything can be
 * reached. Then adds a few loops, where there is a short way for one.
 */
export function carveDungeon(rng: Rng, options: DungeonOptions): DungeonPlan {
    const { cell, loops = 0 } = options;
    const slots = walk(rng, options);
    const { placed, links, columns, rows, size } = arrange(rng, chooseRooms(rng, slots, options));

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

    const placeDoor = (door: Door, { column, row }: Cell): Door => ({
        ...door,
        column: door.column + column,
        row: door.row + row,
    });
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

    const passages = links.map(({ a, b, doorA, doorB }) => {
        const [from, to] = [placeDoor(doorA, a), placeDoor(doorB, b)];
        const [start, end] = [getOutside(from), getOutside(to)];
        const isAcross = SIDES[from.side].x !== 0;
        // Bends are in the middle of the gap between two columns or rows, where no room is.
        const bend =
            (isAcross
                ? Math.max(columns.get(a.slot.x).start, columns.get(b.slot.x).start)
                : Math.max(rows.get(a.slot.y).start, rows.get(b.slot.y).start)) -
            (GAP + PASSAGE) / 2;
        const corners = isAcross
            ? [
                  { column: bend, row: start.row },
                  { column: bend, row: end.row },
              ]
            : [
                  { column: start.column, row: bend },
                  { column: end.column, row: bend },
              ];
        const way: Cell[] = [start];
        for (const corner of [...corners, end]) way.push(...stepTo(way.at(-1) ?? start, corner));
        return addPassage(b.slot.role === 'branch' ? 'branch' : 'path', from, to, way);
    });

    // Loops may start at any door that is still shut, but never lead to the boss.
    const isShut = (door: Door) => grid[door.row]?.[door.column]?.value === '#';
    const doorsOf = (one: PlacedRoom) =>
        one.room.doors.map((door) => placeDoor(door, one)).filter(isShut);
    const path = placed.filter(({ slot }) => slot.role === 'start' || slot.role === 'path');
    const pairs = path
        .flatMap((from, index) =>
            SKIPS.flatMap((skip) => {
                const to = path[index + skip];
                return to ? [{ from, to, order: getNextFloat(rng) }] : [];
            }),
        )
        .sort((a, b) => a.order - b.order);
    const joined = new Set<PlacedRoom>();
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
        if (!found) continue;
        passages.push(addPassage('loop', found.from, found.to, found.way));
        joined.add(from).add(to);
    }

    const rooms = placed.map((one) => describeRoom(one, one.slot.role, cell));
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

/** Whether a cell of `Dungeon.rows` is floor, whatever stands on it, rather than wall. */
export const isGround = (value: string | undefined): boolean =>
    value === '.' || value === 'o' || value === 'x';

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
