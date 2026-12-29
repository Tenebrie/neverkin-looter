import { getWearPerSecond } from '../../sim/buffs.ts';
import type { Content } from '../../sim/content.ts';
import type { SimEvent } from '../../sim/events.ts';
import type { DamageType } from '../../sim/stats.ts';
import type { Actor } from '../../sim/world.ts';
import type { DamageBySource, DamageSource } from '../damageSources.ts';
import { DAMAGE_SOURCES } from '../damageSources.ts';

// Finds out where the damage that someone took came from. The game only tells how much a hit dealt and what most
// of it was, so this listens to the effects that each type leaves, and derives the rest.

/** What hits dealt of each type since it was last asked, by who took it. */
const heard = new WeakMap<object, Map<DamageType, number>>();
const listening = new WeakMap<Content, Content>();

/** The same game, except that it tells what each type of a hit dealt. */
export function listenToTypes(content: Content): Content {
    const known = listening.get(content);
    if (known) return known;
    const damageTypes = Object.fromEntries(
        Object.entries(content.damageTypes ?? {}).map(([type, def]) => {
            if (def.heals !== undefined) return [type, def];
            const onHit: typeof def.onHit = (ctx, amount) => {
                const sums = heard.get(ctx.target) ?? new Map<DamageType, number>();
                heard.set(ctx.target, sums);
                sums.set(type as DamageType, (sums.get(type as DamageType) ?? 0) + amount);
                def.onHit?.(ctx, amount);
            };
            return [type, { ...def, onHit }];
        }),
    ) as NonNullable<Content['damageTypes']>;
    const changed = { ...content, damageTypes };
    listening.set(content, changed);
    return changed;
}

/** What takes someone's health without hitting, and how fast, to be asked before a tick. */
export const readWear = (content: Content, target: Actor, giver: Actor) =>
    Object.entries(target.buffs).flatMap(([name, buff]) => {
        const perSecond = getWearPerSecond(content, name, buff, giver);
        return perSecond > 0 ? [{ name, perSecond }] : [];
    });

/** Splits what someone lost in one tick, of which hits that others know of are in `events`. */
export function splitLoss(
    target: Actor,
    lost: number,
    events: readonly SimEvent[],
    wearing: ReturnType<typeof readWear>,
): DamageBySource {
    const split: Partial<Record<DamageSource, number>> = {};
    const add = (source: DamageSource, amount: number) => {
        if (amount > 1e-6) split[source] = (split[source] ?? 0) + amount;
    };
    let [hit, struck, starstruck] = [0, 0, 0];
    for (const event of events) {
        if (event.type !== 'hit' || event.target !== target.id) continue;
        hit += event.amount;
        if (event.cause === 'strike') struck += event.amount;
        // Ribbons share hits too, but don't say from whom.
        if (event.from !== undefined) starstruck += event.amount;
    }
    const types = [...(heard.get(target) ?? [])];
    heard.delete(target);
    const typed = types.reduce((sum, [, amount]) => sum + amount, 0);
    // An attack takes less by hitting someone who had a part in it before, but its types leave as much as ever.
    const direct = Math.min(typed, hit - struck - starstruck);
    for (const [type, amount] of types)
        add(type as DamageSource, typed > 0 ? (amount * direct) / typed : 0);
    add('lightning', struck);
    add('starstruck', starstruck);
    add('other', hit - struck - starstruck - direct);
    const worn = lost - hit;
    const pace = wearing.reduce((sum, { perSecond }) => sum + perSecond, 0);
    if (pace === 0) add('other', worn);
    for (const { name, perSecond } of wearing)
        add(name in DAMAGE_SOURCES ? (name as DamageSource) : 'other', (worn * perSecond) / pace);
    return split;
}
