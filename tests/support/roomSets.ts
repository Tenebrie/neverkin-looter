import type { DoorMark, RoomPlan, Turns } from '../../src/sim/roomPlan.ts';
import { DOOR_SIGNS, DOOR_STEP } from '../../src/sim/roomPlan.ts';
import type { Rng } from '../../src/sim/rng.ts';
import { getNextFloat, getRandomInt } from '../../src/sim/rng.ts';
import type { RoomChoice } from '../../src/sim/roomWalk.ts';

// Rooms that are hard to put together, for tests: large ones, ones with few doors, and ones with marks.

/** The first cell of each door by its side, without the wall, and its mark if it has one. */
type Doors = Partial<
    Record<'top' | 'right' | 'bottom' | 'left', readonly (number | [number, DoorMark])[]>
>;

/** A room without anything but what is for `sign`: a purpose, or monsters if missing. None for a quiet one. */
export function drawBox(
    [width, height]: readonly [number, number],
    doors: Doors,
    { turns = 'any', sign }: { turns?: Turns; sign?: '@' | '*' | '$' | 'quiet' } = {},
): RoomPlan {
    const grid: string[][] = Array.from({ length: height + 2 }, (_, y) =>
        Array.from({ length: width + 2 }, (__, x) =>
            x === 0 || y === 0 || x === width + 1 || y === height + 1 ? '#' : '.',
        ),
    );
    const put = (x: number, y: number, value: string) => {
        const line = grid[y];
        if (line) line[x] = value;
    };
    for (const [side, starts] of Object.entries(doors) as [
        keyof Doors,
        (number | [number, DoorMark])[],
    ][])
        for (const one of starts) {
            const [start, mark] = typeof one === 'number' ? [one, 'any' as const] : one;
            for (const at of [start + 1, start + 2])
                if (side === 'top' || side === 'bottom')
                    put(at, side === 'top' ? 0 : height + 1, DOOR_SIGNS[mark]);
                else put(side === 'left' ? 0 : width + 1, at, DOOR_SIGNS[mark]);
        }
    if (sign === undefined || sign === '$') for (const at of [1, 2, 3]) put(at, 1, `${at}`);
    if (sign && sign !== 'quiet') put(width, height, sign);
    return { turns, plan: grid.map((line) => line.join('')) };
}

/** One of these each, all as likely. */
export const chooseFrom = (...rooms: readonly RoomPlan[]): RoomChoice[] =>
    rooms.map((drawn) => ({ drawn, weight: 1 }));

/** Two doors on each of two sides, and one on the others, as a hub that someone drew. */
export const hub = drawBox([14, 11], { top: [2], right: [7], bottom: [11], left: [4, 8] });
/** The other half of its left side. */
export const twoDoors = drawBox([8, 9], { right: [1, 5], left: [3], top: [2] });

export const roomSets: Readonly<Record<string, readonly RoomChoice[]>> = {
    'only large rooms': chooseFrom(
        hub,
        drawBox([14, 14], { top: [1, 9], right: [1, 5], bottom: [1, 5], left: [2, 10] }),
        drawBox([20, 6], { top: [1, 5, 9], right: [2], bottom: [9, 13, 17], left: [2] }),
        drawBox([8, 8], { bottom: [1, 5], left: [1, 5] }, { sign: '$' }),
        drawBox([10, 10], { right: [1, 5], left: [4] }, { sign: '@' }),
        drawBox([12, 12], { left: [2, 6], top: [2, 6] }, { sign: '*' }),
    ),
    'many marks': chooseFrom(
        drawBox([10, 10], {
            ...{
                left: [
                    [2, 'main'],
                    [6, 'side'],
                ],
                right: [[4, 'main']],
            },
            ...{
                top: [[4, 'side']],
                bottom: [
                    [1, 'side'],
                    [5, 'main'],
                ],
            },
        }),
        drawBox([8, 8], { left: [[3, 'main']], top: [[3, 'main']], bottom: [[3, 'side']] }),
        drawBox([6, 12], {
            right: [
                [1, 'side'],
                [5, 'side'],
                [9, 'side'],
            ],
            top: [[1, 'main']],
            bottom: [[3, 'main']],
        }),
        drawBox([6, 6], { top: [[2, 'side']], left: [[1, 'main']], right: [2] }, { sign: '$' }),
        drawBox([6, 6], { top: [[2, 'main']], left: [[1, 'side']] }, { sign: '@' }),
        drawBox([6, 6], { top: [[2, 'main']], left: [[1, 'side']] }, { sign: '*' }),
    ),
    'few doors': chooseFrom(
        drawBox([6, 6], { left: [2], right: [2], bottom: [3] }, { turns: 'fixed' }),
        drawBox([6, 6], { left: [2], top: [2] }, { turns: 'fixed' }),
        drawBox([6, 6], { bottom: [2], top: [2] }, { turns: 'fixed' }),
        drawBox([9, 4], { top: [1, 5] }),
        drawBox([4, 4], { left: [1], bottom: [1] }, { sign: 'quiet' }),
        drawBox([4, 4], { top: [1] }, { sign: '$', turns: 'fixed' }),
        drawBox([4, 4], { right: [1] }, { sign: '@', turns: 'fixed' }),
        drawBox([8, 8], { left: [3] }, { sign: '*', turns: 'fixed' }),
    ),
};

/** A few rooms of any size, with any doors that a room can have. */
export function rollRoomSet(rng: Rng): RoomChoice[] {
    const pick = <T>(...list: readonly T[]) => list[getRandomInt(rng, 0, list.length - 1)];
    const rollSide = (length: number) => {
        const start = getRandomInt(rng, 0, Math.min(DOOR_STEP - 1, length - 2));
        const chance = pick(0, 0.3, 0.7) ?? 0;
        return Array.from({ length: 6 }, (_, index) => start + index * DOOR_STEP)
            .filter((at) => at <= length - 2 && getNextFloat(rng) < chance)
            .map((at): [number, DoorMark] => [
                at,
                pick<DoorMark>('any', 'any', 'main', 'side') ?? 'any',
            ]);
    };
    const rollBox = (sign?: Parameters<typeof drawBox>[2] & object) => {
        const [width, height] = [getRandomInt(rng, 4, 20), getRandomInt(rng, 4, 20)];
        const doors = {
            ...{ top: rollSide(width), bottom: rollSide(width) },
            ...{ left: rollSide(height), right: rollSide(height) },
        };
        // A room without a door is none.
        const isShut = Object.values(doors).every(({ length }) => length === 0);
        return drawBox([width, height], isShut ? { top: [1] } : doors, {
            ...sign,
            turns: pick<Turns>('any', 'mirrored', 'fixed') ?? 'any',
        });
    };
    return chooseFrom(
        ...[rollBox(), rollBox(), rollBox(), rollBox({ sign: 'quiet' })],
        ...[
            rollBox({ sign: '$' }),
            rollBox({ sign: '$' }),
            rollBox({ sign: '@' }),
            rollBox({ sign: '*' }),
        ],
    );
}
