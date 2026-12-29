import { createAbilities } from '../sim/abilities.ts';
import { createCombat } from '../sim/combat.ts';
import type { Content } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import type { Ground } from '../sim/ground.ts';
import { passReel } from '../sim/setBacks.ts';
import type { Action } from '../sim/skills.ts';
import type { Actor, Handling } from '../sim/world.ts';
import { createWorld } from '../sim/world.ts';

/**
 * Plays out our own skills on a copy of what we see, so they look right at any lag. It only
 * produces events to show. Damage and healing come from the server.
 */
export function createSkillPrediction(
    content: Content,
    show: (event: SimEvent) => void,
    /** Where walls are now, as the session knows them. */
    getGround: () => Ground,
    /** What the server's world says about that, see `World.handling`. */
    getHandling: () => Handling | undefined = () => undefined,
) {
    const world = createWorld();
    /** Skill code holds on to actors while it waits, so each one must stay the same object. */
    const copies = new Map<number, Actor>();

    const showAllButDeaths = (event: SimEvent) => {
        if (event.type !== 'death' && !('unforeseen' in event)) show(event);
    };
    const ignore = () => {};
    const combat = createCombat(content, world, { emit: showAllButDeaths }, getGround);
    const abilities = createAbilities(
        content,
        world,
        combat,
        showAllButDeaths,
        {
            goHome: ignore,
            summon: ignore,
            ties: {
                of: () => [],
                tie: ignore,
                untie: ignore,
            },
            lay: ignore,
            carrying: {
                canPickUp: () => false,
                pickUp: ignore,
                passengersOf: () => [],
                putDown: ignore,
            },
        },
        (error) => console.error('A skill failed:', error),
    );

    const copyOf = (actor: Actor): Actor => {
        const last: Partial<Actor> = copies.get(actor.id) ?? {};
        // Nobody tells us who reels, so we go by our own hits.
        const { reel } = last;
        // What it no longer has, such as being in a group, is gone from the copy too.
        for (const key of Object.keys(last)) if (!(key in actor)) Reflect.deleteProperty(last, key);
        const copy = Object.assign(last, structuredClone(actor));
        if (reel) copy.reel = reel;
        copies.set(actor.id, copy);
        return copy;
    };

    return {
        /** Call once per tick, before our player acts. */
        tick(player: Actor, others: readonly Actor[]): void {
            const handling = getHandling();
            if (handling) world.handling = handling;
            else delete world.handling;
            world.actors = [player, ...others].map(copyOf);
            for (const copy of world.actors) passReel(content, copy, world.handling?.setBack);
            const present = new Set(world.actors.map(({ id }) => id));
            for (const [id, copy] of copies) {
                if (present.has(id)) continue;
                copy.health = 0;
                copies.delete(id);
            }
            if (player.health <= 0) abilities.cancel(player.id);
            // What is due since the last tick goes by how that one ended, as the server continues skills
            // only after everyone has acted.
            void abilities.resume();
            world.tick++;
        },

        start: (player: Actor, action: Readonly<Action>, ticksLate: number) =>
            abilities.start(copyOf(player), action, ticksLate),
    };
}
