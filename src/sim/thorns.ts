import { getRadius } from './actorStats.ts';
import type { Combat } from './combat.ts';
import type { Content } from './content.ts';
import { getActorDef, getBuffDef } from './content.ts';
import { getStats } from './stats.ts';
import type { Actor, World } from './world.ts';

/**
 * How close an enemy is whose hits count as melee, in world units: about as far as a monster's swing
 * reaches. What a hit came from isn't known.
 */
export const MELEE_REACH = 3;

/** Lets thorns answer hits: those of whoever was hit, and those that someone else lends, see `lendsThorns`. */
export function createThorns(content: Content, world: World, combat: () => Combat) {
    const findActor = (id: number) => world.actors.find((actor) => actor.id === id);
    return {
        /** Someone was hit, whether or not it went through. */
        struck(actor: Actor, source: number): void {
            const by = findActor(source);
            if (!by || by.health <= 0) return;
            if (getActorDef(content, by).team === getActorDef(content, actor).team) return;
            const [x, y] = [by.position.x - actor.position.x, by.position.y - actor.position.y];
            const isClose = Math.hypot(x, y) <= MELEE_REACH + getRadius(content, by);
            // Each has thorns only once, also if they stand among those they lent.
            const owners = new Set<Actor>();
            if (isClose && actor.health > 0) owners.add(actor);
            for (const name in by.buffs) {
                const lender = getBuffDef(content, name).lendsThorns
                    ? findActor(by.buffs[name]?.source ?? -1)
                    : undefined;
                if (lender) owners.add(lender);
            }
            for (const owner of owners) {
                const { thorns } = getStats(content, owner);
                if (thorns <= 0) continue;
                const types = { physical: 1 };
                const hit = { source: owner.id, target: by, amount: thorns, types };
                combat().attack({ ...hit, cause: 'item' }, () => {});
            }
        },
    };
}
