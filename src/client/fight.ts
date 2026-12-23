import { TICK_RATE } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import type { Actor } from '../sim/world.ts';

/** How long after the last hit, given or taken, a fight goes on. */
export const FIGHT_TICKS = 2 * TICK_RATE;
/** How close an opponent has to be for it, about as far as the window shows. */
export const FIGHT_RANGE = 12;

/**
 * Whether the player is in a fight, so that their clicks are meant for it. It ends as soon as nobody
 * is left to fight nearby, so what the last one dropped can be picked up at once.
 */
export function createFight(content: Content) {
    let lastHitAt = -Infinity;
    return {
        /** Call once per frame with what happened since the last one. `time` is in ticks. */
        update(
            player: Actor,
            actors: readonly Actor[],
            events: readonly SimEvent[],
            time: number,
        ): boolean {
            const isOwn = (event: SimEvent) =>
                event.type === 'hit' && (event.source === player.id || event.target === player.id);
            if (events.some(isOwn)) lastHitAt = time;
            if (time - lastHitAt >= FIGHT_TICKS) return false;
            const { team } = getActorDef(content, player.kind);
            const { x, y } = player.position;
            return actors.some(
                ({ kind, health, position }) =>
                    health > 0 &&
                    getActorDef(content, kind).team !== team &&
                    Math.hypot(position.x - x, position.y - y) < FIGHT_RANGE,
            );
        },
    };
}
