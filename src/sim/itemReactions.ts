import type { BuffName } from './names.ts';
import type { AffixContext } from './affixes.ts';
import { changeAffixState } from './affixes.ts';
import type { Attempt } from './attempt.ts';
import { getMaxHealth, getRadius, getTitle } from './actorStats.ts';
import { getHarmLeft, getKeptBuildUp, giveBuff, takeBuff } from './buffs.ts';
import type { Combat, TypePart } from './combat.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { SimEvent } from './events.ts';
import { amountOf, countHealing } from './healing.ts';
import { getWornItems } from './inventory.ts';
import { TICK_RATE } from './config.ts';
import type { AffixState } from './items.ts';
import { getItemDef } from './items.ts';
import { isEvading } from './skills.ts';
import type { DamageMix, DamageType, Stats } from './stats.ts';
import { getMainType, getStats, isOnLowHealth } from './stats.ts';
import type { SkillVfx } from './vfx.ts';
import type { Actor, Vec2, World } from './world.ts';
import { getWornState, listWornAffixes } from './wornAffixes.ts';

/**
 * What an item can see and do when it reacts to what its wearer does. Runs only on the server. What
 * an item deals leaves the effects of its damage types, unless it is quiet. Its hits set off no item
 * directly, but their static can fill a shocked enemy's buildup, and the lightning that follows is
 * the wearer's strike, which items react to. Such chains end, because lightning leaves no effects of its own.
 * Kills count too: everyone dies only once, so a chain of them ends when the pack does.
 */
export interface ItemContext {
    readonly wearer: Actor;
    /** Seconds since the world began. */
    readonly now: number;
    maxHealthOf(actor: Actor): number;
    isOnLowHealth(actor: Actor): boolean;
    /** How long ago counts as recent for the wearer, in seconds. */
    readonly recently: number;
    /** What everything adds up to for someone, as `getStats` has it. */
    statsOf(actor: Actor): Stats;
    /** Players and bosses can't be locked down for long, so effects that would stop short. */
    canBeLockedDown(actor: Actor): boolean;
    isEvading(): boolean;
    stacksOf(actor: Actor, buff: BuffName): number;
    /** The health that a buff would still take from someone, such as all of their burning. */
    harmLeft(actor: Actor, buff: BuffName): number;
    /** Given by the wearer. */
    give(actor: Actor, buff: BuffName, stacks?: number): void;
    /** Takes away everything, unless told how much. */
    take(actor: Actor, buff: BuffName, stacks?: number): void;
    /**
     * Pulls someone a little towards a point: by this much, and at most half of the way until they would touch someone
     * there, so that two who are pulled to each other only meet. It cancels nothing that they are about to do, and lets
     * whatever moves them already go on. Otherwise as `SkillContext.push`, so those who are heavy move half as far.
     */
    tug(actor: Actor, to: Vec2, by: number): void;
    /** The wearer's opponents that touch a circle and aren't behind a wall, as seen from its middle. */
    opponentsNear(point: Vec2, radius: number): Actor[];
    /** Those on the wearer's side that touch a circle, the wearer too. */
    friendsNear(point: Vec2, radius: number): Actor[];
    /** With the wearer's Healing Power, and no more than `most` with it. Returns how much that is. */
    heal(actor: Actor, amount: number, options?: { most?: number }): number;
    /**
     * Leaves the effects of this much damage of each type, as if it had landed, but harms nobody.
     * Each type counts as a whole hit of its own, see `AilmentContext.share`.
     */
    afflict(target: Actor, parts: Partial<Record<DamageType, number>>): void;
    /**
     * Hits one opponent for the wearer, wherever it is. A quiet hit leaves no effects of its types.
     * A defended one is already through the target's defences, such as a share of a hit that it
     * took, so nothing takes from it again and nothing wears down, see `Attack.defended`.
     */
    damage(
        target: Actor,
        amount: number,
        types: DamageMix,
        options?: { quiet?: boolean; defended?: boolean },
    ): void;
    /**
     * Hits every opponent that `opponentsNear` finds, and everyone sees an explosion there: in the item's theme or
     * else its main type's, and as the style says or else as its main type explodes.
     */
    explode(
        center: Vec2,
        radius: number,
        amount: number,
        types: DamageMix,
        style?: Explosion,
    ): void;
    /** Only the explosion, as `explode` shows it. */
    show(center: Vec2, radius: number, type: DamageType, style?: Explosion): void;
}

type Explosion = NonNullable<SkillVfx['explosion']>;

/** What an item reacts to. Two of the same item worn at once react twice. */
export interface ItemReactions {
    /** The wearer hit someone, with a skill or with lightning they set off. */
    hit?(ctx: ItemContext, hit: LandedHit): void;
    /** A skill that the wearer used hit someone: once for each use, however many it hits. */
    swing?(ctx: ItemContext, swing: LandedSwing): void;
    /** Someone died whom the wearer hurt last, with the buffs they had. */
    kill?(ctx: ItemContext, death: { target: Actor; had: Actor['buffs'] }): void;
    /**
     * The wearer landed a killing blow: someone died whom they hurt last, or shortly before, see
     * `ASSIST_SECONDS`. So several can each land one on the same enemy.
     */
    killingBlow?(ctx: ItemContext, death: { target: Actor }): void;
    /** The same for anyone on the wearer's side, the wearer too, wherever they are. */
    allyKillingBlow?(ctx: ItemContext, death: { by: Actor; target: Actor }): void;
    /** The wearer's resistance against a type took this much of a hit. */
    absorbed?(ctx: ItemContext, absorbed: { type: DamageType; amount: number }): void;
    /**
     * An opponent hit the wearer, who lives, for this much before the barrier took its part. What
     * it was hit with isn't known, so whether it was in melee goes by where `by` is.
     */
    struck?(ctx: ItemContext, struck: { by: Actor; amount: number }): void;
    /** A hit emptied the wearer's barrier, or it filled up again after one. */
    barrier?(ctx: ItemContext, change: 'broken' | 'refilled'): void;
    /** Every tick, while the wearer lives. */
    update?(ctx: ItemContext): void;
}

export interface LandedSwing {
    /** The first one that it hit. */
    target: Actor;
    /** The buffs that made it stronger, and lost a stack for it, see `BuffDef.nextSwing`. */
    spent: readonly BuffName[];
}

export interface LandedHit {
    target: Actor;
    amount: number;
    types: DamageMix;
    critical: boolean;
    /** Set when it came from something other than a skill, such as a strike of lightning. */
    cause?: 'strike';
}

/** How long someone who is tugged takes to get there. */
const TUG_SECONDS = 0.15;

/** Lets items react to what their wearers do. */
export function createItemReactions(
    content: Content,
    world: Pick<World, 'actors' | 'tick'>,
    combat: () => Combat,
    emit: (event: SimEvent) => void,
    afflict: (target: Actor, source: number, parts: Partial<Record<DamageType, TypePart>>) => void,
    attempt: Attempt,
) {
    const contextOf = (wearer: Actor, item: string): ItemContext => {
        const { team } = getActorDef(content, wearer);
        const show = (center: Vec2, radius: number, types: DamageMix, style?: Explosion) =>
            emit({
                type: 'explosion',
                source: wearer.id,
                kind: wearer.kind,
                item,
                damageType: getMainType(types),
                ...(style && { vfx: style }),
                position: { ...center },
                radius,
            });
        const near = (point: Vec2, radius: number, friends: boolean) =>
            world.actors.filter((actor) => {
                if (actor.health <= 0 || (getActorDef(content, actor).team === team) !== friends)
                    return false;
                const [x, y] = [actor.position.x - point.x, actor.position.y - point.y];
                return Math.hypot(x, y) <= radius + getRadius(content, actor);
            });
        const opponentsNear = (point: Vec2, radius: number) =>
            near(point, radius, false).filter((actor) => combat().sees(point, actor));
        const damage = (
            target: Actor,
            amount: number,
            types: DamageMix,
            { quiet = false, defended = false }: { quiet?: boolean; defended?: boolean } = {},
        ) => {
            const attack = {
                source: wearer.id,
                target,
                amount,
                types,
                quiet,
                cause: 'item' as const,
                ...(defended && { defended }),
            };
            combat().attack(attack, () => {});
        };
        return {
            wearer,
            now: world.tick / TICK_RATE,
            maxHealthOf: (actor) => getMaxHealth(content, actor),
            statsOf: (actor) => getStats(content, actor),
            canBeLockedDown: (actor) =>
                getActorDef(content, actor).team !== 'players' &&
                getTitle(content, actor) === undefined,
            isEvading: () => isEvading(content, wearer),
            stacksOf: (actor, buff) => actor.buffs[buff]?.stacks ?? 0,
            harmLeft: (actor, buff) => getHarmLeft(actor.buffs[buff]),
            give: (actor, buff, stacks) =>
                giveBuff(content, actor, buff, wearer.id, {
                    stacks,
                    kept: getKeptBuildUp(content, wearer),
                }),
            isOnLowHealth: (actor) => isOnLowHealth(content, actor),
            recently: (content.words?.recently ?? 0) + getStats(content, wearer).recentlyLonger,
            take: (actor, buff, stacks) => takeBuff(actor, buff, stacks),
            tug(actor, to, by) {
                if (actor.drag) return;
                const [x, y] = [to.x - actor.position.x, to.y - actor.position.y];
                const distance = Math.hypot(x, y);
                const room = distance / 2 - getRadius(content, actor);
                if (room <= 0) return;
                const part = Math.min(by, room) / distance;
                combat().push(actor, { x: x * part, y: y * part }, TUG_SECONDS, false);
            },
            opponentsNear,
            friendsNear: (point, radius) => near(point, radius, true),
            heal(actor, amount, { most } = {}) {
                const healing = countHealing(content, wearer, amount, most);
                combat().heal(actor, healing);
                return amountOf(healing);
            },
            afflict(target, parts) {
                const whole: Partial<Record<DamageType, TypePart>> = {};
                for (const [type, amount] of Object.entries(parts) as [DamageType, number][])
                    whole[type] = { amount, share: 1 };
                afflict(target, wearer.id, whole);
            },
            damage,
            explode(center, radius, amount, types, style) {
                show(center, radius, types, style);
                for (const target of opponentsNear(center, radius)) damage(target, amount, types);
            },
            show: (center, radius, type, style) => show(center, radius, { [type]: 1 }, style),
        };
    };

    /** Calls a reaction of everything the actor wears. */
    const react = <Name extends keyof ItemReactions>(
        id: number,
        name: Name,
        ...args: Parameters<NonNullable<ItemReactions[Name]>> extends [ItemContext, ...infer Rest]
            ? Rest
            : never
    ) => {
        const wearer = world.actors.find((actor) => actor.id === id);
        if (!wearer?.inventory || wearer.health <= 0) return;
        const affixes = listWornAffixes(content, wearer);
        const state = getWornState(content, wearer);
        for (const item of getWornItems(wearer.inventory)) {
            const def = getItemDef(content, item.kind);
            const reactions = (def.needs?.(state) ?? true) ? def.react : undefined;
            const reaction = reactions?.[name] as
                ((ctx: ItemContext, ...rest: typeof args) => void) | undefined;
            attempt(() => reaction?.call(reactions, contextOf(wearer, item.kind), ...args));
            for (const { item: on, id: affix, def, value } of affixes) {
                const affixReaction = def.react?.[name] as
                    ((ctx: AffixContext<AffixState>, ...rest: typeof args) => void) | undefined;
                if (on !== item || !affixReaction) continue;
                changeAffixState(def, item, affix, (state) => {
                    const ctx = { ...contextOf(wearer, item.kind), value, state };
                    attempt(() => affixReaction.call(def.react, ctx, ...args));
                });
            }
        }
    };

    return {
        hit: (source: number, hit: LandedHit) => react(source, 'hit', hit),
        swing: (source: number, swing: LandedSwing) => react(source, 'swing', swing),
        kill: (killer: number, target: Actor, had: Actor['buffs']) =>
            react(killer, 'kill', { target, had }),
        killingBlow(source: number, target: Actor) {
            react(source, 'killingBlow', { target });
            const by = world.actors.find(({ id }) => id === source);
            if (!by) return;
            const { team } = getActorDef(content, by);
            for (const ally of world.actors)
                if (ally.inventory && getActorDef(content, ally).team === team)
                    react(ally.id, 'allyKillingBlow', { by, target });
        },
        absorbed: (actor: Actor, type: DamageType, amount: number) =>
            react(actor.id, 'absorbed', { type, amount }),
        struck(actor: Actor, source: number, amount: number) {
            const by = world.actors.find(({ id }) => id === source);
            if (!actor.inventory || !by || by.health <= 0) return;
            const team = (one: Actor) => getActorDef(content, one).team;
            if (team(by) !== team(actor)) react(actor.id, 'struck', { by, amount });
        },
        barrier: (actor: Actor, change: 'broken' | 'refilled') => {
            if (actor.inventory) react(actor.id, 'barrier', change);
        },
        update: (actor: Actor) => {
            if (actor.inventory) react(actor.id, 'update');
        },
    };
}
