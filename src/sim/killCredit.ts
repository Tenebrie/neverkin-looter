import { TICK_RATE } from './config.ts';
import type { World } from './world.ts';

/** Who hurt an enemy this many seconds before it died, or later, has part in its death. */
export const ASSIST_SECONDS = 10;

/**
 * Remembers who hurt whom lately, which decides whose killing blow a death is. It lives with the
 * simulation, as abilities do, so a copied world starts without it.
 */
export function createKillCredit(world: Pick<World, 'tick'>) {
    /** By who was hurt, then by who hurt them, the tick of the last time. */
    const hurt = new Map<number, Map<number, number>>();
    const isRecent = (tick: number) => world.tick - tick <= ASSIST_SECONDS * TICK_RATE;
    return {
        note(target: number, source: number): void {
            if (target === source) return;
            const by = hurt.get(target) ?? new Map<number, number>();
            // Those who are too late, or else they gather for as long as someone lives.
            if (!by.has(source))
                for (const [other, tick] of by) if (!isRecent(tick)) by.delete(other);
            hurt.set(target, by.set(source, world.tick));
        },
        /** Someone died: everyone with part in it, `killer` first, who hurt them last. */
        settle(target: number, killer: number): number[] {
            const others = [...(hurt.get(target) ?? [])]
                .filter(([, tick]) => isRecent(tick))
                .map(([source]) => source);
            hurt.delete(target);
            return [...new Set([killer, ...others])];
        },
        /** Call when an actor leaves the world. */
        forget: (id: number) => void hurt.delete(id),
    };
}
