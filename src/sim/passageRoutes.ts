// Finds ways for passages between rooms that are already in their places, around everything else.

import type { Cell, Door, Side } from './roomPlan.ts';
import { SIDES } from './roomPlan.ts';

/** How wide passages are, in cells. As wide as doors. */
export const PASSAGE = 2;
/** What a bend costs, in cells, so that ways are straight where they can be. */
const BEND = 2;

/** What is in a cell of the floor plan. */
export type Use = 'rock' | 'room' | 'passage';

/** A passage by the first cell of each step, from the top left, from one doorway to the other. */
export type Way = readonly Cell[];

interface Step extends Cell {
    side: Side;
    cost: number;
    /** Where the way began. */
    door: Door;
    before?: Step;
}

/**
 * The first cell of a passage right outside of a door. At the top and left, that is one further away, as a passage is
 * two cells wide.
 */
export function getOutside({ side, column, row }: Door): Cell {
    const { x, y } = SIDES[side];
    const away = side === 'top' || side === 'left' ? PASSAGE : 1;
    return { column: column + x * away, row: row + y * away };
}

/**
 * The cheapest way from one of these doors to one of those, up to a length in cells. It keeps a wall between itself
 * and other passages, so it never leads anywhere else.
 */
export function findWay(
    getUse: (cell: Cell) => Use | undefined,
    from: readonly Door[],
    to: readonly Door[],
    longest: number,
): { from: Door; to: Door; way: Way } | undefined {
    const isUse = ({ column, row }: Cell, around: number, fits: (use?: Use) => boolean) => {
        for (let y = -around; y < PASSAGE + around; y++)
            for (let x = -around; x < PASSAGE + around; x++)
                if (!fits(getUse({ column: column + x, row: row + y }))) return false;
        return true;
    };
    const isFree = (cell: Cell) =>
        isUse(cell, 0, (use) => use === 'rock') && isUse(cell, 1, (use) => use !== 'passage');
    const goals = to.map((door) => ({
        ...getOutside(door),
        side: SIDES[door.side].opposite,
        door,
    }));
    /** At least this far from the closest door that it could lead to. */
    const measureRest = ({ column, row }: Cell) =>
        Math.min(...goals.map((goal) => Math.abs(goal.column - column) + Math.abs(goal.row - row)));
    const isSame = (a: Cell, b: Cell) => a.column === b.column && a.row === b.row;

    /** By cost, so that the cheapest is always next. */
    const waiting: Step[][] = [];
    const add = (step: Step) => {
        if (step.cost + measureRest(step) <= longest) (waiting[step.cost] ??= []).push(step);
    };
    for (const door of from) add({ ...getOutside(door), side: door.side, cost: 0, door });
    const visited = new Set<string>();
    for (let cost = 0; cost < waiting.length; cost++) {
        const steps = waiting[cost] ?? [];
        // Grows while it is gone through.
        for (const step of steps) {
            const { column, row, side, door } = step;
            const key = `${column},${row},${side}`;
            if (visited.has(key) || !isFree(step)) continue;
            visited.add(key);
            const goal = goals.find((one) => isSame(one, step) && one.side === side);
            if (goal) {
                const way: Cell[] = [];
                for (let one: Step | undefined = step; one; one = one.before)
                    if (!way[0] || !isSame(way[0], one))
                        way.unshift({ column: one.column, row: one.row });
                return { from: door, to: goal.door, way };
            }
            for (const next of Object.keys(SIDES) as Side[]) {
                if (next === SIDES[side].opposite) continue;
                // Turning on the spot, so that a bend is a square of its own.
                const isAhead = next === side;
                const { x, y } = isAhead ? SIDES[side] : { x: 0, y: 0 };
                add({
                    ...{ column: column + x, row: row + y, side: next, door },
                    ...{ cost: cost + (isAhead ? 1 : BEND), before: step },
                });
            }
        }
    }
    return undefined;
}
