import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import type { Vec2 } from './world.ts';

/** A floor plan made of square cells. Plain data, so it can be sent to clients. */
export interface Dungeon {
    /** The world position of the first cell's corner. */
    origin: Vec2;
    /** The length of a cell's side. */
    cell: number;
    /** One character per cell: `.` is floor, `o` is floor with a pillar on it, anything else is solid. */
    rows: readonly string[];
    entrance: Vec2;
}

/** Far enough from the town that nothing in one can reach the other. */
export const DUNGEON_ORIGIN: Readonly<Vec2> = { x: 1000, y: 1000 };

export interface DungeonOptions {
    cell: number;
    /** How many rooms lead from the entrance to the end, including both. */
    path: number;
    /** How many rooms lie off that path. */
    branches: number;
    /** The smallest and largest side of a room, in cells. */
    room: readonly [number, number];
    /** The side of the last room, in cells. */
    end: number;
    /** Which shapes rooms may have, apart from the first and last. Listed twice is twice as likely. */
    shapes?: readonly RoomShape[];
}

/** A hall is long, with a row of pillars along both sides. */
export type RoomShape = 'box' | 'round' | 'hall';

export interface DungeonRoom {
    role: 'start' | 'path' | 'branch' | 'end';
    shape: RoomShape;
    center: Vec2;
    width: number;
    height: number;
}

/** The way from one room to the next. */
export interface Passage {
    /** Whether it is part of the path to the end, or only leads to a side room. */
    role: 'path' | 'branch';
    /** The middle of where it leaves the room closer to the entrance. */
    mouth: Vec2;
    /** Which way it goes from there, with a length of 1. */
    direction: Vec2;
    /** Along its middle, a cell apart, leaving out the rooms at both ends. */
    points: Vec2[];
}

export interface DungeonPlan {
    dungeon: Dungeon;
    rooms: DungeonRoom[];
    passages: Passage[];
    /** Where pillars stand. */
    pillars: Vec2[];
}

const CORRIDOR = 2;
const MARGIN = 2;
/** In cells. Even, so that corridors meet them in the middle. */
const HALL = { length: 12, width: 8 };
const ROUND = 10;

interface Slot {
    x: number;
    y: number;
    role: DungeonRoom['role'];
    shape: RoomShape;
    /** The room it was reached from. */
    from?: Slot;
    width: number;
    height: number;
    /** Centre, in cells. */
    cx: number;
    cy: number;
}

/** A whole number from `low` to `high`, both included. */
export function getRandomInt(rng: Rng, low: number, high: number): number {
    return low + Math.floor(getNextFloat(rng) * (high - low + 1));
}

/**
 * Lays rooms out on a coarse grid: a path that never turns back, and side rooms next to it. Then
 * joins each one to the room it was reached from, so everything can be reached.
 */
export function carveDungeon(rng: Rng, options: DungeonOptions): DungeonPlan {
    const { cell, path, branches, room, end, shapes = ['box'] } = options;
    const longest = shapes.map((shape) =>
        shape === 'hall' ? HALL.length : shape === 'round' ? ROUND : 0,
    );
    // Leaves at least a few solid cells between neighbours.
    const pitch = Math.max(room[1], end, ...longest) + 4;
    const taken = new Set<string>();
    const slots: Slot[] = [];

    const pick = <T>(list: readonly T[]): T | undefined =>
        list[getRandomInt(rng, 0, list.length - 1)];
    const add = (x: number, y: number, role: Slot['role'], from?: Slot): Slot => {
        const isPlain = role === 'start' || role === 'end';
        const shape = (isPlain ? undefined : pick(shapes)) ?? 'box';
        const side = () => (role === 'end' ? end : getRandomInt(rng, room[0], room[1]));
        const getSides = (): [number, number] => {
            if (shape === 'round') return [ROUND, ROUND];
            if (shape === 'box') return [side(), side()];
            const { length, width } = HALL;
            return getNextFloat(rng) < 0.5 ? [length, width] : [width, length];
        };
        const [width, height] = getSides();
        const shift = () => (role === 'end' ? 0 : getRandomInt(rng, -1, 1));
        const slot = {
            x,
            y,
            role,
            shape,
            width,
            height,
            cx: x * pitch + shift(),
            cy: y * pitch + shift(),
        };
        const added = from ? { ...slot, from } : slot;
        taken.add(`${x},${y}`);
        slots.push(added);
        return added;
    };
    const freeNextTo = ({ x, y }: Slot, sides: readonly (readonly [number, number])[]) =>
        sides
            .map(([dx, dy]) => [x + dx, y + dy] as const)
            .filter(([nextX, nextY]) => !taken.has(`${nextX},${nextY}`));

    // Never going left means it can't get stuck.
    const onward = [
        [1, 0],
        [0, 1],
        [0, -1],
    ] as const;
    let last = add(0, 0, 'start');
    for (let i = 1; i < path; i++) {
        const next = pick(freeNextTo(last, onward));
        if (!next) break;
        last = add(next[0], next[1], i === path - 1 ? 'end' : 'path', last);
    }
    for (let i = 0; i < branches; i++) {
        const open = slots
            .filter(({ role }) => role === 'path')
            .map((slot) => ({ slot, free: freeNextTo(slot, [...onward, [-1, 0]]) }))
            .filter(({ free }) => free.length > 0);
        const chosen = pick(open);
        const spot = chosen && pick(chosen.free);
        if (chosen && spot) add(spot[0], spot[1], 'branch', chosen.slot);
    }

    const half = Math.ceil(pitch / 2) + MARGIN;
    const left = Math.min(...slots.map(({ cx }) => cx)) - half;
    const top = Math.min(...slots.map(({ cy }) => cy)) - half;
    const columns = Math.max(...slots.map(({ cx }) => cx)) + half - left;
    const lines = Math.max(...slots.map(({ cy }) => cy)) + half - top;
    const grid = Array.from({ length: lines }, () => Array.from({ length: columns }, () => '#'));
    const set = (x: number, y: number, value: string) => {
        const line = grid[y - top];
        if (line?.[x - left] !== undefined) line[x - left] = value;
    };

    /** Clears a corridor between two points that share a row or column. */
    const dig = (x1: number, y1: number, x2: number, y2: number) => {
        for (let y = Math.min(y1, y2); y < Math.max(y1, y2) + CORRIDOR; y++) {
            for (let x = Math.min(x1, x2); x < Math.max(x1, x2) + CORRIDOR; x++)
                set(x - 1, y - 1, '.');
        }
    };
    const ways: { slot: Slot; from: Slot; corners: (readonly [number, number])[] }[] = [];
    for (const slot of slots) {
        const { x, cx, cy, from } = slot;
        if (!from) continue;
        if (x === from.x) {
            const bend = Math.round((cy + from.cy) / 2);
            dig(from.cx, from.cy, from.cx, bend);
            dig(from.cx, bend, cx, bend);
            dig(cx, bend, cx, cy);
            ways.push({
                slot,
                from,
                corners: [
                    [from.cx, from.cy],
                    [from.cx, bend],
                    [cx, bend],
                    [cx, cy],
                ],
            });
        } else {
            const bend = Math.round((cx + from.cx) / 2);
            dig(from.cx, from.cy, bend, from.cy);
            dig(bend, from.cy, bend, cy);
            dig(bend, cy, cx, cy);
            ways.push({
                slot,
                from,
                corners: [
                    [from.cx, from.cy],
                    [bend, from.cy],
                    [bend, cy],
                    [cx, cy],
                ],
            });
        }
    }

    const toWorld = (x: number, y: number): Vec2 => ({
        x: DUNGEON_ORIGIN.x + (x - left) * cell,
        y: DUNGEON_ORIGIN.y + (y - top) * cell,
    });
    const pillars: Vec2[] = [];
    const addPillars = (places: readonly (readonly [number, number])[]) => {
        for (const [x, y] of places) {
            if (grid[y - top]?.[x - left] !== '.') continue;
            set(x, y, 'o');
            pillars.push(toWorld(x + 0.5, y + 0.5));
        }
    };
    for (const { role, shape, cx, cy, width, height } of slots) {
        const x1 = cx - Math.floor(width / 2);
        const y1 = cy - Math.floor(height / 2);
        // Cut corners make rooms look less like boxes.
        const cut = getRandomInt(rng, 0, 2);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const toCorner = Math.min(x, width - 1 - x) + Math.min(y, height - 1 - y);
                const toMiddle = Math.hypot(x + 0.5 - width / 2, y + 0.5 - height / 2);
                const isFloor = shape === 'round' ? toMiddle <= width / 2 : toCorner >= cut;
                if (isFloor) set(x1 + x, y1 + y, '.');
            }
        }
        if (shape === 'hall') {
            // Corridors are two cells wide and come in at the middle, so leave that open.
            const both = (near: number) => [-near - 1, near];
            const places = both(1).concat(both(3));
            addPillars(
                places.flatMap((along) =>
                    both(2).map((aside) =>
                        width > height
                            ? ([cx + along, cy + aside] as const)
                            : ([cx + aside, cy + along] as const),
                    ),
                ),
            );
            continue;
        }
        if (role === 'start' || Math.min(width, height) < 7 || getNextFloat(rng) < 0.35) continue;
        const away = role === 'end' ? 3 : 2;
        addPillars([
            [cx - away - 1, cy - away - 1],
            [cx + away, cy - away - 1],
            [cx - away - 1, cy + away],
            [cx + away, cy + away],
        ]);
    }

    const isInRoom = (x: number, y: number) =>
        slots.some(({ cx, cy, width, height }) => {
            const [x1, y1] = [cx - Math.floor(width / 2), cy - Math.floor(height / 2)];
            return x >= x1 && x <= x1 + width && y >= y1 && y <= y1 + height;
        });
    const passages = ways.map(({ slot, from, corners }): Passage => {
        const direction = { x: Math.sign(slot.x - from.x), y: Math.sign(slot.y - from.y) };
        const points: Vec2[] = [];
        for (const [i, [endX, endY]] of corners.entries()) {
            const start = corners[i - 1];
            if (!start) continue;
            const [startX, startY] = start;
            const steps = Math.max(Math.abs(endX - startX), Math.abs(endY - startY));
            for (let step = 0; step < steps; step++) {
                const x = startX + ((endX - startX) * step) / steps;
                const y = startY + ((endY - startY) * step) / steps;
                if (!isInRoom(x, y)) points.push(toWorld(x, y));
            }
        }
        /** From a room's centre to its edge. Rooms with an odd side aren't centred exactly. */
        const toEdge = (way: number, size: number) =>
            way > 0 ? size - Math.floor(size / 2) : way * Math.floor(size / 2);
        return {
            role: slot.role === 'branch' ? 'branch' : 'path',
            mouth: toWorld(
                from.cx + toEdge(direction.x, from.width),
                from.cy + toEdge(direction.y, from.height),
            ),
            direction,
            points,
        };
    });

    const rooms = slots.map(({ role, shape, cx, cy, width, height }) => ({
        role,
        shape,
        center: toWorld(
            cx - Math.floor(width / 2) + width / 2,
            cy - Math.floor(height / 2) + height / 2,
        ),
        width: width * cell,
        height: height * cell,
    }));
    return {
        dungeon: {
            origin: { ...DUNGEON_ORIGIN },
            cell,
            rows: grid.map((line) => line.join('')),
            entrance: toWorld(slots[0]?.cx ?? 0, slots[0]?.cy ?? 0),
        },
        rooms,
        passages,
        pillars,
    };
}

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
