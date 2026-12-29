import { getMaxHealth, getRadius, getTitle } from './actorStats.ts';
import { changeAffixState } from './affixes.ts';
import { getPlainHit } from './ailments.ts';
import type { Attempt } from './attempt.ts';
import type { SelfContext } from './buffs.ts';
import {
    createSelfContext,
    fillBuildUp,
    getHarmLeft,
    getKeptBuildUp,
    giveBuff,
    takeBuff,
} from './buffs.ts';
import type { Attack, Combat, TypePart } from './combat.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef, getBuffDef } from './content.ts';
import { changeBarrier } from './defences.ts';
import type { SimEvent } from './events.ts';
import { amountOf, asItIs, countHealing } from './healing.ts';
import { getWornItems } from './inventory.ts';
import type { AffixState } from './items.ts';
import { getItemDef } from './items.ts';
import { turnActor } from './movement.ts';
import type { BuffName, SkillName } from './names.ts';
import { isDodging } from './skills.ts';
import type { DamageMix, DamageType, Stats } from './stats.ts';
import { getMainType, getStats, isOnLowHealth } from './stats.ts';
import type { SkillVfx } from './vfx.ts';
import type { Actor, Vec2, World } from './world.ts';
import { getWornState, listWornAffixes } from './wornAffixes.ts';

/**
 * Everything that content can react to, by one name for each. Nobody subscribes: whatever someone is, has on them
 * or wears listens for as long as that is so, see `tell` for the order. Runs only on the server. What clients have
 * to foresee is in `Replayed`.
 *
 * What a reaction deals is no `hit`, so that reactions don't set each other off. But its static can fill a shocked
 * enemy's buildup, and the lightning that follows is a hit again. Such chains end, because lightning leaves no
 * effects of its own. Kills count too: everyone dies only once, so a chain of them ends when the pack does.
 */
export interface Reactions<Context = MomentContext> {
    /** Every tick while it lives. For what has to notice something at once, or follow it. */
    update?(ctx: Context): void;
    /**
     * Four times a second while it lives, just before lasting damage, and `step` is the seconds in between. For
     * amounts that add up over time.
     */
    pulse?(ctx: Context, step: number): void;
    /** It hit someone, with a skill or with lightning it set off. */
    hit?(ctx: Context, hit: LandedHit & { cause?: 'strike' }): void;
    /** The same, and also for whatever reactions, thorns and ties deal. Comes before `hit`. */
    anyHit?(ctx: Context, hit: LandedHit): void;
    /** A skill that it used hit someone: once for each use, however many it hits. */
    swing?(ctx: Context): void;
    /** Someone died whom it hurt last, with the buffs they had. Only one gets this for each death. */
    kill?(ctx: Context, death: Death): void;
    /**
     * Someone died whom it hurt last or shortly before, see `ASSIST_SECONDS`, so several can get this for the same
     * death. Players know it as a killing blow.
     */
    killOrAssist?(ctx: Context, death: Death): void;
    /** The same for anyone on its side, itself too, wherever they are. */
    allyKillOrAssist?(ctx: Context, death: Death & { ally: Actor }): void;
    /** A hit landed on it, whatever its barrier takes of that. Buffs also hear the one that kills their owner. */
    hitTaken?(ctx: Context, hit: TakenDamage): void;
    /** It took damage and lives, from a hit or from what lasts, such as burning. */
    damaged?(ctx: Context, damage: TakenDamage): void;
    /** The same for someone else on its side, not far away. */
    allyDamaged?(ctx: Context, damage: TakenDamage): void;
    /** Its resistance against a type took this much of a hit. */
    absorbed?(ctx: Context, absorbed: { type: DamageType; amount: number }): void;
    /** Its barrier took this much of a hit. Comes before `hitTaken`, also if the rest kills. */
    shielded?(ctx: Context, hit: TakenDamage): void;
}

/** What clients replay to predict their own player, which can go only by what `SelfContext` offers. */
export interface Replayed {
    /** Every tick while it lives. */
    update?(self: SelfContext): void;
    /** The time of the buff has run out. */
    end?(self: SelfContext): void;
}

export interface LandedHit {
    target: Actor;
    amount: number;
    types: DamageMix;
    critical: boolean;
    /** Set when it came from something other than a skill, such as a strike of lightning. */
    cause?: Attack['cause'];
}

export interface Death {
    target: Actor;
    /** The buffs they had. */
    had: Actor['buffs'];
}

/** What it was hit with isn't known, so whether that was in melee goes by where `by` is. */
export interface TakenDamage {
    /** Before the barrier took its part, or only that part for `shielded`. */
    amount: number;
    /** The id of whoever did it, who may be gone. */
    source: number;
    /** The same one, if they are an opponent and alive. */
    by: Actor | undefined;
}

/**
 * What any reaction can see and do. What it does counts as whoever wears it or is it, or for a buff as whoever
 * gave it. What it deals leaves the effects of its damage types, unless it is quiet.
 */
export interface MomentContext {
    /** Who listens: the wearer, whoever has the buff, or the actor. */
    readonly self: Readonly<Actor>;
    /** Seconds since the world began. */
    readonly now: number;
    /** The part of its health that is left, from 0 to 1. */
    readonly healthLeft: number;
    /** On the side of the players, who never lose control for long. */
    readonly isPlayer: boolean;
    /** How long ago counts as recent for it, in seconds. */
    readonly recently: number;
    isDodging(): boolean;
    isOnLowHealth(actor: Actor): boolean;
    /** What everything adds up to for someone, as `getStats` has it. */
    statsOf(actor: Actor): Stats;
    stacksOf(actor: Actor, buff: BuffName): number;
    /** The health that a buff would still take from someone, such as all of their burning. */
    harmLeft(actor: Actor, buff: BuffName): number;
    /** `source` is the id of who gives it, if it shouldn't count as given like everything else. */
    give(actor: Actor, buff: BuffName, stacks?: number, source?: number): void;
    /** Takes away everything, unless told how much. */
    take(actor: Actor, buff: BuffName, stacks?: number): void;
    /** Fills a buildup by this much of 100, and says whether that was the last of it. It is empty again then. */
    fill(actor: Actor, buff: BuffName, amount: number): boolean;
    /** Important enough to have a title, such as a boss. */
    isTitled(actor: Actor): boolean;
    /** From 0 to 1. */
    random(): number;
    /** Opponents that touch a circle and aren't behind a wall, as seen from its middle. */
    opponentsNear(point: Vec2, radius: number): Actor[];
    /** Those on the same side that touch a circle, itself too. */
    friendsNear(point: Vec2, radius: number): Actor[];
    /** With Healing Power, and no more than `most` with it. Returns how much that is. */
    heal(actor: Actor, amount: number, options?: { most?: number }): number;
    /** What there is of someone's barrier now. */
    barrierOf(actor: Actor): number;
    /** Adds to someone's barrier, whether they have one of their own or not. It fades back to where that settles. */
    grantBarrier(actor: Actor, amount: number): void;
    /** Gives someone up to `most` of the barrier that `self` has. */
    shareBarrier(actor: Actor, most: number): void;
    /**
     * Leaves the effects of this much damage of each type, as if it had landed, but harms nobody.
     * Each type counts as a whole hit of its own, see `TypePart`.
     */
    afflict(target: Actor, parts: Partial<Record<DamageType, number>>): void;
    /** What a plain hit of this type deals, whose effects are as strong as usual. */
    plainHit(type: DamageType): number;
    /**
     * Hits one opponent, wherever it is. A quiet hit leaves no effects of its types.
     * A defended one is already through the target's defences, such as a share of a hit that it
     * took, so nothing takes from it again and nothing wears down, see `Attack.defended`.
     */
    damage(
        target: Actor,
        amount: number,
        types: DamageMix,
        options?: { quiet?: boolean; defended?: boolean },
    ): void;
    /** Takes health without hitting. Can kill. */
    wear(target: Actor, amount: number): void;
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
    /** `self` uses a skill on top of what it is doing, aimed at whoever has this id. */
    cast(skill: SkillName, at: number): void;
}

type Explosion = NonNullable<SkillVfx['explosion']>;

export interface AffixContext<State extends AffixState> extends MomentContext {
    /** What it rolled, with the Affix Power that it gets. */
    readonly value: number;
    /** What it remembers, to read and change as it likes. The engine keeps, saves and sends it. */
    readonly state: State;
}

export interface BuffContext extends MomentContext {
    /** How many there were when the moment came. */
    readonly stacks: number;
}

export interface ActorContext<Memory extends object = object> extends MomentContext {
    /** Starts out as `ActorDef.memory`, and is kept for as long as the actor exists. */
    readonly memory: Memory;
    /** Everyone there is, itself among them. */
    readonly everyone: readonly Readonly<Actor>[];
    /** Shows a text above its head to everyone, until it is changed. Undefined removes it. */
    readonly setLabel: (text: string | undefined) => void;
    /**
     * Turns towards the nearest living enemy, if one is this close, at this many radians per second.
     */
    readonly watchEnemy: (within: number, speed: number) => void;
}

type MomentName = keyof Reactions;
/** What comes with a moment. */
type What<Name extends MomentName> =
    Parameters<NonNullable<Reactions[Name]>> extends [MomentContext, ...infer Rest] ? Rest : never;

/** Chains of these end by themselves, see `Reactions`. */
const ENDING: ReadonlySet<MomentName> = new Set([
    ...(['hit', 'swing', 'kill', 'killOrAssist', 'allyKillOrAssist'] as const),
]);

/** How far away someone notices what happens to an ally. About as far as players can see. */
const ALLY_DISTANCE = 20;

/** Tells content what happens. */
export function createMoments(
    content: Content,
    world: Pick<World, 'actors' | 'tick'>,
    combat: () => Combat,
    emit: (event: SimEvent) => void,
    afflict: (target: Actor, source: number, parts: Partial<Record<DamageType, TypePart>>) => void,
    cast: (user: Actor, skill: SkillName, at: Vec2) => void,
    attempt: Attempt,
) {
    const findActor = (id: number) => world.actors.find((actor) => actor.id === id);
    const teamOf = (actor: Actor) => getActorDef(content, actor).team;

    /** `source` is the id of whoever it all counts as, who may be gone. `item` is what they do it with. */
    const contextOf = (self: Actor, source = self.id, item?: string): MomentContext => {
        const doer = source === self.id ? self : findActor(source);
        const show = (center: Vec2, radius: number, types: DamageMix, style?: Explosion) =>
            emit({
                type: 'explosion',
                source,
                kind: (doer ?? self).kind,
                ...(item !== undefined && { item }),
                damageType: getMainType(types),
                ...(style && { vfx: style }),
                position: { ...center },
                radius,
            });
        const near = (point: Vec2, radius: number, friends: boolean) => {
            const team = teamOf(doer ?? self);
            return world.actors.filter((actor) => {
                if (actor.health <= 0 || (teamOf(actor) === team) !== friends) return false;
                const [x, y] = [actor.position.x - point.x, actor.position.y - point.y];
                return Math.hypot(x, y) <= radius + getRadius(content, actor);
            });
        };
        const opponentsNear = (point: Vec2, radius: number) =>
            near(point, radius, false).filter((actor) => combat().sees(point, actor));
        const damage: MomentContext['damage'] = (
            target,
            amount,
            types,
            { quiet = false, defended = false } = {},
        ) => {
            const attack = { source, target, amount, types, quiet, cause: 'item' as const };
            combat().attack({ ...attack, ...(defended && { defended }) }, () => {});
        };
        return {
            self,
            now: world.tick / TICK_RATE,
            get healthLeft() {
                return self.health / getMaxHealth(content, self);
            },
            get isPlayer() {
                return teamOf(self) === 'players';
            },
            get recently() {
                return (content.words?.recently ?? 0) + getStats(content, self).recentlyLonger;
            },
            isDodging: () => isDodging(content, self),
            isOnLowHealth: (actor) => isOnLowHealth(content, actor),
            statsOf: (actor) => getStats(content, actor),
            stacksOf: (actor, buff) => actor.buffs[buff]?.stacks ?? 0,
            harmLeft: (actor, buff) => getHarmLeft(actor.buffs[buff]),
            give: (actor, buff, stacks, giver = source) =>
                giveBuff(content, actor, buff, giver, {
                    stacks,
                    kept: doer ? getKeptBuildUp(content, doer) : 0,
                }),
            take: (actor, buff, stacks) => takeBuff(actor, buff, stacks),
            fill: (actor, buff, amount) =>
                fillBuildUp(content, actor, buff, source, { amount, full: {} }) !== undefined,
            isTitled: (actor) => getTitle(content, actor) !== undefined,
            random: () => createSelfContext(content, self).random(),
            opponentsNear,
            friendsNear: (point, radius) => near(point, radius, true),
            heal(actor, amount, { most } = {}) {
                const healing = doer ? countHealing(content, doer, amount, most) : asItIs(amount);
                combat().heal(actor, healing);
                return amountOf(healing);
            },
            barrierOf: ({ barrier = 0 }) => barrier,
            grantBarrier: changeBarrier,
            shareBarrier(actor, most) {
                const shared = Math.min(most, self.barrier ?? 0);
                changeBarrier(self, -shared);
                changeBarrier(actor, shared);
            },
            afflict(target, parts) {
                const whole: Partial<Record<DamageType, TypePart>> = {};
                for (const [type, amount] of Object.entries(parts) as [DamageType, number][])
                    whole[type] = { amount, share: 1 };
                afflict(target, source, whole);
            },
            plainHit: (type) => (doer ? getPlainHit(content, doer, type) : 0),
            damage,
            wear(target, amount) {
                if (amount > 0) combat().wear(target, amount, source);
            },
            explode(center, radius, amount, types, style) {
                show(center, radius, types, style);
                for (const target of opponentsNear(center, radius)) damage(target, amount, types);
            },
            show: (center, radius, type, style) => show(center, radius, { [type]: 1 }, style),
            cast(skill, at) {
                const target = findActor(at);
                if (target) cast(self, skill, { ...target.position });
            },
        };
    };

    const getActorTools = (self: Actor): Omit<ActorContext, keyof MomentContext> => ({
        memory: (self.memory ??= { ...getActorDef(content, self).memory }),
        everyone: world.actors,
        setLabel(text) {
            if (text === undefined) delete self.label;
            else self.label = text;
        },
        watchEnemy(within, speed) {
            const { x, y } = self.position;
            let nearest: Actor | undefined;
            let closest = within;
            for (const other of world.actors) {
                if (other.health <= 0 || teamOf(other) === teamOf(self)) continue;
                const distance = Math.hypot(other.position.x - x, other.position.y - y);
                if (distance > closest || (nearest && distance === closest)) continue;
                [nearest, closest] = [other, distance];
            }
            if (nearest) turnActor(self, nearest.position, speed);
        },
    });

    /** Who is in the middle of answering what. */
    const answering = new Set<string>();

    /**
     * Tells everything that listens for someone, in this order: what they are, their buffs from the oldest on, and
     * what they wear by its slots, each item before its implicit and affixes. Two of the same item react twice. The
     * dead hear nothing, except that buffs hear the hit that kills their owner.
     */
    const tell = <Name extends MomentName>(self: Actor, name: Name, ...what: What<Name>): void => {
        /**
         * `who` is unique to a listener. While it answers something, it isn't told of what follows from that by the
         * same name, or two that hit each other back would never end.
         */
        const answer = <Context>(
            who: string,
            react: Reactions<Context> | undefined,
            run: (call: (ctx: Context) => void) => void,
        ) => {
            const reaction = react?.[name] as
                ((ctx: Context, ...rest: What<Name>) => void) | undefined;
            if (!reaction) return;
            const key = `${self.id} ${name} ${who}`;
            if (answering.has(key)) return;
            if (!ENDING.has(name)) answering.add(key);
            attempt(() => run((ctx) => reaction.call(react, ctx, ...what)));
            answering.delete(key);
        };

        if (self.health > 0)
            answer('actor', getActorDef(content, self).react, (call) =>
                call(Object.assign(contextOf(self), getActorTools(self))),
            );
        for (const buff of Object.keys(self.buffs)) {
            const had = self.buffs[buff];
            // One before it may have taken it, or killed them.
            if (!had || (self.health <= 0 && name !== 'hitTaken')) continue;
            const { source, stacks } = had;
            answer(`buff ${buff}`, getBuffDef(content, buff).react, (call) =>
                call(Object.assign(contextOf(self, source), { stacks })),
            );
        }
        if (self.health <= 0 || !self.inventory) return;
        const affixes = listWornAffixes(content, self);
        const worn = getWornState(content, self);
        for (const item of getWornItems(self.inventory)) {
            const def = getItemDef(content, item.kind);
            const context = () => contextOf(self, self.id, item.kind);
            if (def.needs?.(worn) ?? true)
                answer(`item ${item.id}`, def.react, (call) => call(context()));
            for (const { item: on, id, def: affix, value } of affixes) {
                if (on !== item) continue;
                answer(`affix ${item.id} ${id}`, affix.react, (call) =>
                    changeAffixState(affix, item, id, (state) =>
                        call(Object.assign(context(), { value, state })),
                    ),
                );
            }
        }
    };

    const describe = (actor: Actor, amount: number, source: number): TakenDamage => {
        const by = findActor(source);
        const isOpponent = by && by.health > 0 && teamOf(by) !== teamOf(actor);
        return { amount, source, by: isOpponent ? by : undefined };
    };

    return {
        tell,
        hitTaken: (actor: Actor, amount: number, source: number) =>
            tell(actor, 'hitTaken', describe(actor, amount, source)),
        shielded: (actor: Actor, amount: number, source: number) =>
            tell(actor, 'shielded', describe(actor, amount, source)),
        damaged(actor: Actor, amount: number, source: number): void {
            const damage = describe(actor, amount, source);
            tell(actor, 'damaged', damage);
            const { x, y } = actor.position;
            for (const ally of world.actors) {
                if (ally === actor || teamOf(ally) !== teamOf(actor)) continue;
                if (Math.hypot(ally.position.x - x, ally.position.y - y) <= ALLY_DISTANCE)
                    tell(ally, 'allyDamaged', damage);
            }
        },
        /** `killer` hurt them last, and `credited` are all who hurt them lately. */
        died(death: Death, killer: number, credited: Iterable<number>): void {
            const last = findActor(killer);
            if (last) tell(last, 'kill', death);
            for (const id of credited) {
                const ally = findActor(id);
                if (!ally) continue;
                tell(ally, 'killOrAssist', death);
                for (const other of world.actors)
                    if (teamOf(other) === teamOf(ally))
                        tell(other, 'allyKillOrAssist', { ...death, ally });
            }
        },
    };
}
