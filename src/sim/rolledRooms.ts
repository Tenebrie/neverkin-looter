// Rooms that nobody drew. They are rolled as a drawing, so that everything else about them is as for the others.

import type { Rng } from './rng.ts';
import { getNextFloat, getRandomInt } from './rng.ts';
import type { Cell, Room } from './roomPlan.ts';
import { getRoom } from './roomPlan.ts';

/** A hall is long, with a row of pillars along both sides. */
export type RoomShape = 'box' | 'round' | 'hall';

/** The sides of boxes, in cells and without their walls. */
export interface RolledSizes {
    /** The smallest and largest of most rooms. */
    room: readonly [number, number];
    /** That of the last room. */
    end: number;
}

export type RolledFor = 'start' | 'path' | 'branch' | 'end';

/** In cells. Even, so that passages meet them in the middle. */
const HALL = { length: 12, width: 8 };
const ROUND = 10;
/** How many places it has for groups, as many as a room can have packs. */
const GROUPS = 3;
/** How many places are tried for each of them, to take the one furthest from the others. */
const TRIES = 6;
/** How many cells a group is from the chest at least. */
const FROM_CHEST = 2;
/** How likely a room that has the space for pillars has none. */
const BARE = 0.35;

/** Rolls a room of this shape. It has a door in the middle of every side, so it fits anywhere. */
export function rollRoom(
    rng: Rng,
    shape: RoomShape,
    use: RolledFor,
    { room, end }: RolledSizes,
): Room {
    const side = () => (use === 'end' ? end : getRandomInt(rng, room[0], room[1]));
    const getSides = (): [number, number] => {
        if (shape === 'round') return [ROUND, ROUND];
        if (shape === 'box') return [side(), side()];
        const { length, width } = HALL;
        return getNextFloat(rng) < 0.5 ? [length, width] : [width, length];
    };
    const [width, height] = getSides();
    const [middleX, middleY] = [Math.floor(width / 2), Math.floor(height / 2)];
    // Cut corners make rooms look less like boxes.
    const cut = getRandomInt(rng, 0, 2);
    // Without the walls, which come around it at the end.
    const grid: string[][] = Array.from({ length: height }, (_, y) =>
        Array.from({ length: width }, (__, x) => {
            const toCorner = Math.min(x, width - 1 - x) + Math.min(y, height - 1 - y);
            const toMiddle = Math.hypot(x + 0.5 - width / 2, y + 0.5 - height / 2);
            const isFloor = shape === 'round' ? toMiddle <= width / 2 : toCorner >= cut;
            return isFloor ? '.' : '#';
        }),
    );
    const isFree = (x: number, y: number) => grid[y]?.[x] === '.';
    const put = (x: number, y: number, value: string) => {
        const line = grid[y];
        if (line && isFree(x, y)) line[x] = value;
    };

    if (use === 'start') put(middleX, middleY, '@');
    if (use === 'end') put(middleX, middleY, '*');
    if (use === 'branch') put(middleX, middleY, '$');

    /** One on each side of the middle, which stays open for passages. */
    const both = (middle: number, away: number) => [middle - away - 1, middle + away];
    const putPillars = (columns: readonly number[], rows: readonly number[]) => {
        for (const x of columns) for (const y of rows) put(x, y, 'o');
    };
    if (shape === 'hall') {
        const along = (middle: number) => [...both(middle, 1), ...both(middle, 3)];
        if (width > height) putPillars(along(middleX), both(middleY, 2));
        else putPillars(both(middleX, 2), along(middleY));
    } else if (use !== 'start' && Math.min(width, height) >= 7 && getNextFloat(rng) >= BARE) {
        const away = use === 'end' ? 3 : 2;
        putPillars(both(middleX, away), both(middleY, away));
    }

    const inset = shape === 'round' || cut > 0 ? 1 : 0;
    for (const x of [inset, width - 1 - inset])
        for (const y of [inset, height - 1 - inset]) put(x, y, 'c');

    if (use === 'path' || use === 'branch') {
        const free = grid.flatMap((line, row) =>
            line.flatMap((_, column): Cell[] => {
                const away = Math.max(Math.abs(column - middleX), Math.abs(row - middleY));
                const isClear = use === 'path' || away >= FROM_CHEST;
                return isFree(column, row) && isClear ? [{ column, row }] : [];
            }),
        );
        const chosen: Cell[] = [];
        while (chosen.length < GROUPS) {
            const gapTo = (cell: Cell) =>
                chosen.includes(cell)
                    ? -1
                    : Math.min(
                          Infinity,
                          ...chosen.map((other) =>
                              Math.hypot(other.column - cell.column, other.row - cell.row),
                          ),
                      );
            const [best] = Array.from(
                { length: TRIES },
                () => free[getRandomInt(rng, 0, free.length - 1)],
            )
                .flatMap((cell) => (cell ? [{ cell, gap: gapTo(cell) }] : []))
                .sort((a, b) => b.gap - a.gap);
            // Rolling the same few cells again and again is unlikely, and rolling on helps.
            if (best && best.gap >= 0) chosen.push(best.cell);
        }
        for (const [index, { column, row }] of chosen.entries()) put(column, row, `${index + 1}`);
    }

    const isDoor = (at: number, middle: number) => at === middle - 1 || at === middle;
    const wall = (length: number, middle: number) =>
        Array.from({ length }, (_, at) => (isDoor(at, middle) ? '+' : '#')).join('');
    const edge = `#${wall(width, middleX)}#`;
    return getRoom({
        turns: 'fixed',
        plan: [
            edge,
            ...grid.map((line, y) => {
                const end = isDoor(y, middleY) ? '+' : '#';
                return `${end}${line.join('')}${end}`;
            }),
            edge,
        ],
    });
}
