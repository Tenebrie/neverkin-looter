import { TICK_RATE } from './config.ts';

/** How far apart a player and the server may be in total, in world units, before it runs out. */
const FULL = 10;
const REGAINED_PER_SECOND = 1;

/**
 * Players decide what happened on their screen. Where that differs from what the server would have
 * expected, it uses up some of their trust, which comes back over time. Without enough of it, the
 * server goes by its own view.
 */
export function createTrust() {
    const left = new Map<number, number>();
    return {
        /** Whether to believe a claim this many units away from the server's view. */
        spend(id: number, units: number): boolean {
            const available = left.get(id) ?? FULL;
            if (units > available) return false;
            left.set(id, available - units);
            return true;
        },
        /** Call once per tick. */
        recover(): void {
            for (const [id, units] of left) {
                left.set(id, Math.min(FULL, units + REGAINED_PER_SECOND / TICK_RATE));
            }
        },
        forget: (id: number) => left.delete(id),
    };
}

export type Trust = ReturnType<typeof createTrust>;
