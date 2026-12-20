import type { Rng } from './rng.ts';
import { nextFloat } from './rng.ts';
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
}

export interface DungeonRoom {
  role: 'start' | 'path' | 'branch' | 'end';
  center: Vec2;
  width: number;
  height: number;
}

export interface DungeonPlan {
  dungeon: Dungeon;
  rooms: DungeonRoom[];
  /** Where pillars stand. */
  pillars: Vec2[];
}

const CORRIDOR = 2;
const MARGIN = 2;

interface Slot {
  x: number;
  y: number;
  role: DungeonRoom['role'];
  /** The room it was reached from. */
  from?: Slot;
  width: number;
  height: number;
  /** Centre, in cells. */
  cx: number;
  cy: number;
}

/** A whole number from `low` to `high`, both included. */
export function randomInt(rng: Rng, low: number, high: number): number {
  return low + Math.floor(nextFloat(rng) * (high - low + 1));
}

/**
 * Lays rooms out on a coarse grid: a path that never turns back, and side rooms next to it. Then
 * joins each one to the room it was reached from, so everything can be reached.
 */
export function carveDungeon(rng: Rng, options: DungeonOptions): DungeonPlan {
  const { cell, path, branches, room, end } = options;
  // Leaves at least a few solid cells between neighbours.
  const pitch = Math.max(room[1], end) + 4;
  const taken = new Set<string>();
  const slots: Slot[] = [];

  const add = (x: number, y: number, role: Slot['role'], from?: Slot): Slot => {
    const side = () => (role === 'end' ? end : randomInt(rng, room[0], room[1]));
    const [width, height] = [side(), side()];
    const shift = () => (role === 'end' ? 0 : randomInt(rng, -1, 1));
    const slot = { x, y, role, width, height, cx: x * pitch + shift(), cy: y * pitch + shift() };
    const added = from ? { ...slot, from } : slot;
    taken.add(`${x},${y}`);
    slots.push(added);
    return added;
  };
  const freeNextTo = ({ x, y }: Slot, sides: readonly (readonly [number, number])[]) =>
    sides
      .map(([dx, dy]) => [x + dx, y + dy] as const)
      .filter(([nextX, nextY]) => !taken.has(`${nextX},${nextY}`));
  const pick = <T>(list: readonly T[]): T | undefined => list[randomInt(rng, 0, list.length - 1)];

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
      for (let x = Math.min(x1, x2); x < Math.max(x1, x2) + CORRIDOR; x++) set(x - 1, y - 1, '.');
    }
  };
  for (const { x, cx, cy, from } of slots) {
    if (!from) continue;
    if (x === from.x) {
      const bend = Math.round((cy + from.cy) / 2);
      dig(from.cx, from.cy, from.cx, bend);
      dig(from.cx, bend, cx, bend);
      dig(cx, bend, cx, cy);
    } else {
      const bend = Math.round((cx + from.cx) / 2);
      dig(from.cx, from.cy, bend, from.cy);
      dig(bend, from.cy, bend, cy);
      dig(bend, cy, cx, cy);
    }
  }

  const toWorld = (x: number, y: number): Vec2 => ({
    x: DUNGEON_ORIGIN.x + (x - left) * cell,
    y: DUNGEON_ORIGIN.y + (y - top) * cell,
  });
  const pillars: Vec2[] = [];
  for (const { role, cx, cy, width, height } of slots) {
    const x1 = cx - Math.floor(width / 2);
    const y1 = cy - Math.floor(height / 2);
    // Cut corners make rooms look less like boxes.
    const cut = randomInt(rng, 0, 2);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const toCorner = Math.min(x, width - 1 - x) + Math.min(y, height - 1 - y);
        if (toCorner >= cut) set(x1 + x, y1 + y, '.');
      }
    }
    if (role === 'start' || Math.min(width, height) < 7 || nextFloat(rng) < 0.35) continue;
    const away = role === 'end' ? 3 : 2;
    for (const [x, y] of [
      [cx - away - 1, cy - away - 1],
      [cx + away, cy - away - 1],
      [cx - away - 1, cy + away],
      [cx + away, cy + away],
    ] as const) {
      if (grid[y - top]?.[x - left] !== '.') continue;
      set(x, y, 'o');
      pillars.push(toWorld(x + 0.5, y + 0.5));
    }
  }

  const rooms = slots.map(({ role, cx, cy, width, height }) => ({
    role,
    center: toWorld(cx, cy),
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
    pillars,
  };
}

export function isInside({ origin, cell, rows }: Dungeon, { x, y }: Vec2): boolean {
  const width = (rows[0]?.length ?? 0) * cell;
  return (
    x >= origin.x && y >= origin.y && x < origin.x + width && y < origin.y + rows.length * cell
  );
}
