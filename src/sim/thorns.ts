import type { TakenHit } from './actorHooks.ts';
import { getRadius } from './actorStats.ts';
import { getTargetState } from './affixes.ts';
import type { Combat } from './combat.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import { getAgainstStats, getStats } from './stats.ts';
import type { Actor, World } from './world.ts';

/**
 * How close an enemy is whose hits count as melee, in world units: about as far as a monster's swing
 * reaches. What a hit came from isn't known.
 */
export const MELEE_REACH = 3;

/** Lets thorns answer hits: those of whoever was hit, and those lent against the attacker, see `Buff.lent`. */
export function createThorns(content: Content, world: World, combat: () => Combat) {
    return {
        /** Someone was hit, whether or not it went through. */
        struck(actor: Actor, { source, cause }: Pick<TakenHit, 'source' | 'cause'>): void {
            // Neither do items answer items, so that thorns never go back and forth.
            if (cause === 'item' || cause === 'tie') return;
            const by = world.actors.find(({ id }) => id === source);
            if (!by || by.health <= 0) return;
            if (getActorDef(content, by).team === getActorDef(content, actor).team) return;
            /** By whose they are: each has thorns only once, also if they stand among those they lent. */
            const answers = new Map<number, number>();
            const answer = (id: number, thorns: number) =>
                answers.set(id, Math.max(answers.get(id) ?? 0, thorns));
            const [x, y] = [by.position.x - actor.position.x, by.position.y - actor.position.y];
            const isClose = Math.hypot(x, y) <= MELEE_REACH + getRadius(content, by);
            if (isClose && actor.health > 0) {
                const usual = getStats(content, actor);
                const state = () => getTargetState(content, by);
                const stats = getAgainstStats(content, actor, usual, state) ?? usual;
                answer(actor.id, stats.thorns);
            }
            for (const { lent = {} } of Object.values(by.buffs))
                for (const [id, { thorns }] of Object.entries(lent)) answer(Number(id), thorns);
            for (const [id, amount] of answers) {
                if (amount <= 0) continue;
                const hit = { source: id, target: by, amount, types: { physical: 1 } };
                combat().attack({ ...hit, cause: 'item' }, () => {});
            }
        },
    };
}
