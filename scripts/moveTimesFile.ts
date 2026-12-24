import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { MoveTimes } from '../src/client/render/three/moves/moveTimes.ts';
import { ALL_MOVES } from '../src/sim/vfx.ts';

/** What was tried for some of the moves, by their names. */
export type TriedTimes = Record<string, MoveTimes>;

const PARTS = ['raise', 'hold', 'strike', 'recover'] as const;
const LONGEST = 10;

const isTime = (value: unknown): value is number =>
    typeof value === 'number' && value >= 0 && value <= LONGEST;

/** Reads times from JSON. Undefined if it is anything else. */
export function parseTriedTimes(text: string): TriedTimes | undefined {
    try {
        const all = JSON.parse(text) as Record<string, Record<string, unknown> | null> | null;
        if (typeof all !== 'object' || all === null || Array.isArray(all)) return undefined;
        const tried: TriedTimes = {};
        for (const [move, times] of Object.entries(all)) {
            const [raise, hold, strike, recover] = PARTS.map((part) => times?.[part]);
            if (!ALL_MOVES.some((name) => name === move)) return undefined;
            if (!isTime(raise) || !isTime(hold) || !isTime(strike) || !isTime(recover))
                return undefined;
            tried[move] = { raise, hold, strike, recover };
        }
        return tried;
    } catch {
        return undefined;
    }
}

/** The times that someone tries on the stage of the moves, kept in a file until they are in the code. */
export const createMoveTimesFile = (path: string) => ({
    read(): TriedTimes {
        try {
            return parseTriedTimes(readFileSync(path, 'utf8')) ?? {};
        } catch {
            return {};
        }
    },
    write(tried: TriedTimes): void {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, `${JSON.stringify(tried, null, 4)}\n`);
    },
});
export type MoveTimesFile = ReturnType<typeof createMoveTimesFile>;
