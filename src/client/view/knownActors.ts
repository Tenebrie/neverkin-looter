import { toTicks } from '../../sim/config.ts';
import type { Actor } from '../../sim/world.ts';
import type { ActorsById } from './actorsById.ts';

/** How long someone is remembered. News take as long as the connection is slow. */
const REMEMBERED = toTicks(0.5);

/**
 * Everyone who was in the last picture, and whoever has just left it. The rules take the dead away at once, and what killed
 * them is heard of a little later, when it still matters where they stood.
 */
export function createKnownActors() {
    const all = new Map<number, Actor>();
    const seenAt = new Map<number, number>();
    return {
        all: all as ActorsById,
        /** Call once per frame. */
        see(actors: ActorsById, time: number): void {
            for (const [id, actor] of actors) {
                all.set(id, actor);
                seenAt.set(id, time);
            }
            // Time may jump either way with another world.
            for (const [id, at] of seenAt)
                if (Math.abs(time - at) > REMEMBERED) {
                    all.delete(id);
                    seenAt.delete(id);
                }
        },
    };
}
