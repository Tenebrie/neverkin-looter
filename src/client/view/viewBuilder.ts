import type { Content } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import type { TimedEvent } from '../../net/snapshot.ts';
import type { Tie } from '../../sim/ties.ts';
import type { Ground } from '../../sim/ground.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { DamageNumber } from '../damageNumbers.ts';
import type { View } from '../render/renderer.ts';
import { createActorViews } from './actorViews.ts';
import type { ActorsById } from './actorsById.ts';
import { createKnockLeads } from './knockLeads.ts';
import { createKnownActors } from './knownActors.ts';
import { createLastingEffects } from './lastingEffects.ts';
import { createOneOffEffects } from './oneOffEffects.ts';
import { createRecentDamage } from './recentDamage.ts';
import { createRecentHits } from './recentHits.ts';
import { createRecoils } from './recoils.ts';
import type { FindRollEnd } from './warnings.ts';
import { createWarnings } from './warnings.ts';

/**
 * Turns the game into pictures: which bodies, warnings and effects there are in every frame. How they
 * are drawn is up to the renderer, which gets the result as a `View`.
 *
 * Two things go in. Actors show how things are now, and events tell what has just happened. An event
 * is over at once, but what it looks like takes a moment, so each part remembers what it still needs.
 *
 * All times are in ticks, and may be between two ticks.
 */
export function createViewBuilder(
    content: Content,
    /** Ends what flies at walls, see `Ground.findStop`. Leave it out where nobody shoots. */
    findStop: Ground['findStop'] = (_, to) => to,
    /** The same for what rolls, see `findRollEnd` in `movement.ts`. */
    findRollEnd: FindRollEnd = (_, to) => to,
) {
    let lastEffectId = 0;
    const createEffectId = () => ++lastEffectId;

    const hits = createRecentHits(content);
    const warnings = createWarnings(content, createEffectId, { findStop, findRollEnd });
    const oneOffEffects = createOneOffEffects(content, hits, createEffectId, findStop);
    const lastingEffects = createLastingEffects(content, createEffectId);
    const recoils = createRecoils(content);
    const leads = createKnockLeads(findStop);
    const actorViews = createActorViews(content, hits, recoils, findStop);
    const damage = createRecentDamage(content, actorViews.liftOf);

    /** Everyone as last shown, also who has just gone, as what happened to them comes after that. */
    const known = createKnownActors();

    return {
        /** Call with what has happened, before `view`. `self` is our own player. */
        record(
            events: readonly SimEvent[],
            time: number,
            self?: number,
            /** What the actors only come to now. Our own hits are shown before that, as we foresee them. */
            arrived: readonly TimedEvent[] = events.map((event) => ({ tick: time, event })),
        ): void {
            const actors = known.all;
            for (const event of events) {
                leads.show(event, time, actors);
                hits.record(event, actors, time);
                if (event.type === 'hit' && event.amount > 0 && !event.cause) {
                    const { target } = event;
                    recoils.hit(
                        target,
                        hits.directionOf(target) ?? 0,
                        hits.kindOf(target),
                        actors,
                        time,
                    );
                    recoils.reel(target, hits.directionOf(target) ?? 0, event.reels ?? 0, time);
                }
                damage.record(event, actors, time, self);
                warnings.record(event, time);
                oneOffEffects.record(event, actors, time);
            }
            for (const { tick, event } of arrived) {
                leads.arrive(event, tick, actors);
                if (event.type === 'hit' && event.amount > 0 && !event.cause)
                    recoils.arrive(event.target, event.reels ?? 0, tick);
            }
        },

        /** Call once per frame, with everyone who is there now. */
        view(
            shown: readonly Actor[],
            focus: Vec2,
            time: number,
            ties: readonly Tie[] = [],
        ): Omit<View, 'entities' | 'drops' | 'rift' | 'isInRift'> {
            /** Where the rules have them, which every warning goes by. */
            const real: ActorsById = new Map(shown.map((actor) => [actor.id, actor]));
            const actors: ActorsById = new Map(
                shown.map((actor) => {
                    const lead = leads.update(actor.id, time);
                    const { x, y } = actor.position;
                    const position = lead && { x: x + lead.x, y: y + lead.y };
                    return [actor.id, position ? { ...actor, position } : actor];
                }),
            );
            leads.forgetMissing(real);
            known.see(actors, time);
            hits.forgetOld(time);
            const { areas, flights } = warnings.view(real, time);
            return {
                time: time / TICK_RATE,
                focus,
                actors: actorViews.view(actors, time),
                areas,
                effects: [
                    ...oneOffEffects.view(actors, time),
                    ...flights,
                    ...lastingEffects.view(actors, time, ties),
                ],
            };
        },

        /** Drawn on top of the picture. */
        damageNumbers: (time: number): DamageNumber[] => damage.view(time),

        /** The ghost of their health bar, see `createBarGhosts`. As of the last view. */
        healthGhostOf: (id: number): number | undefined => actorViews.healthGhostOf(id),
    };
}
