import type { AttackKind, Content } from '../../sim/content.ts';
import { getActorDef, isPlayer } from '../../sim/content.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import type { Actor } from '../../sim/world.ts';
import { getWeight, hitFeel } from '../hitFeel.ts';
import { EFFECT_FLIGHTS } from '../render/renderer.ts';
import type { ActorsById } from './actorsById.ts';
import { getSkillVfx } from './skillVfx.ts';

/** Two weapons that take effect within this many ticks of each other are one attack. */
const TOGETHER = 1;

/** A weapon that meets a body, and how much of that is felt on either side. All of it is only for the eye. */
export interface Strike {
    source: number;
    target: number;
    kind: AttackKind;
    /** Away from whoever strikes, in radians. */
    heading: number;
    /** Seconds that the body is held, and that the blade drags. */
    holds: number;
    drags: number;
    /** Whether they die of it, as far as we know. */
    isDeadly: boolean;
    /** How much of its weight the attack has for this one: all of it for the first that it meets. */
    share: number;
}

/** An attack whose hits are still coming. */
interface Use {
    at: number;
    isMelee: boolean;
    /** The first that it met, which gets all of its weight. */
    main?: number;
}

/**
 * Tells how heavy each hit of a melee attack is as it is shown. The first that an attack meets gets all of it, and everyone
 * else a part, so that a swing through a crowd doesn't stop again and again. Whoever dies of it gets more.
 */
export function createStrikes(content: Content) {
    const uses = new Map<number, Use>();

    const isMelee = ({ skill, kind }: EventOf<'skill'>): boolean => {
        const { cast } = getSkillVfx(content, skill, kind);
        return cast === undefined || !(cast in EFFECT_FLIGHTS);
    };
    const getAway = ({ source }: EventOf<'hit'>, target: Actor, actors: ActorsById): number => {
        const from = actors.get(source)?.position ?? target.position;
        return Math.hypot(target.position.x - from.x, target.position.y - from.y);
    };

    return {
        /** Call with all that is shown in a frame, and with everyone as they were last shown. */
        read(
            events: readonly SimEvent[],
            actors: ActorsById,
            time: number,
        ): ReadonlyMap<SimEvent, Strike> {
            const landed: { event: EventOf<'hit'>; target: Actor; use: Use; away: number }[] = [];
            const dead = new Set<number>();
            /** What each one loses in this frame. Of two weapons at once, only both together may kill. */
            const lost = new Map<number, number>();
            for (const event of events) {
                if (event.type === 'death' || event.type === 'shatter') dead.add(event.actor);
                if (event.type === 'skill') {
                    const before = uses.get(event.actor);
                    const isSame = before && Math.abs(time - before.at) <= TOGETHER;
                    if (isSame) before.isMelee ||= isMelee(event);
                    else uses.set(event.actor, { at: time, isMelee: isMelee(event) });
                }
                if (event.type !== 'hit' || !event.attack || event.cause) continue;
                const target = actors.get(event.target);
                const use = uses.get(event.source);
                if (!target || !use?.isMelee || isPlayer(content, target)) continue;
                lost.set(target.id, (lost.get(target.id) ?? 0) + event.amount);
                landed.push({ event, target, use, away: getAway(event, target, actors) });
            }
            // Of those that it meets at the same moment, the closest is the first.
            for (const { use, target } of landed.sort((a, b) => a.away - b.away))
                use.main ??= target.id;

            return new Map(
                landed.map(({ event, target, use }): [SimEvent, Strike] => {
                    const { source, attack: kind = 'light' } = event;
                    // Our own hits are shown before the server says who died of them.
                    const left = target.health + (target.barrier ?? 0);
                    const canDie = getActorDef(content, target).neverDies !== true;
                    const isDeadly =
                        dead.has(target.id) || (canDie && (lost.get(target.id) ?? 0) >= left);
                    const from = actors.get(source)?.position ?? target.position;
                    const { x, y } = target.position;
                    const share = use.main === target.id ? 1 : getWeight(kind, 'crowd');
                    const times = isDeadly ? getWeight(kind, 'kills') : 1;
                    return [
                        event,
                        {
                            ...{ source, target: target.id, kind, share, isDeadly },
                            heading: Math.atan2(y - from.y, x - from.x),
                            holds: getWeight(kind, 'holds') * times * share,
                            drags: hitFeel[kind].drag.value * times,
                        },
                    ];
                }),
            );
        },

        forgetMissing(actors: ActorsById): void {
            for (const id of uses.keys()) if (!actors.has(id)) uses.delete(id);
        },
    };
}
