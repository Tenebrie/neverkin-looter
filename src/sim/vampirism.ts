import { getMaxHealth } from './actorStats.ts';
import type { Combat } from './combat.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { amountOf, countHealing } from './healing.ts';
import { getStats } from './stats.ts';
import type { Actor, World } from './world.ts';

/** The most that Vampirism restores in a second, as a share of maximum health. Far above what usual hits bring. */
export const MOST_VAMPIRISM = 0.1;

/** Gives those who hit a share of the damage back as health, by their Vampirism. */
export function createVampirism(
    content: Content,
    world: World,
    getCombat: () => Pick<Combat, 'heal'>,
) {
    /** What each has restored within the second that began at a tick. */
    const restored = new WeakMap<Actor, { since: number; amount: number }>();
    return {
        /** Someone's hit dealt this much. */
        hit(actor: Actor, dealt: number): void {
            const { vampirism } = getStats(content, actor);
            if (vampirism <= 0 || actor.health <= 0) return;
            const known = restored.get(actor);
            const second =
                known && world.tick - known.since < TICK_RATE
                    ? known
                    : { since: world.tick, amount: 0 };
            const most = getMaxHealth(content, actor) * MOST_VAMPIRISM - second.amount;
            if (most <= 0) return;
            const healing = countHealing(content, actor, dealt * vampirism, most);
            getCombat().heal(actor, healing);
            restored.set(actor, { ...second, amount: second.amount + amountOf(healing) });
        },
    };
}
