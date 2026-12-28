import { seekTreat } from './treats.ts';
import type { BuffName, SkillName } from './names.ts';
import type { Attempt } from './attempt.ts';
import type { Combat } from './combat.ts';
import { TICK_RATE } from './config.ts';
import { getMaxHealth } from './actorStats.ts';
import { FULL_BUILD_UP, gainComposure, resistBuildUp, settleComposure } from './composure.ts';
import type { Content, StaminaDef, Think } from './content.ts';
import { getActorDef, getBuffDef } from './content.ts';
import { isEvading } from './skills.ts';
import type { Healing } from './healing.ts';
import { amountOf, asItIs, countHealing } from './healing.ts';
import type { PointStat } from './statPoints.ts';
import type { DamageAmounts, DamageMix, Power, StatLine, StatName } from './stats.ts';
import { getPower, getStats } from './stats.ts';
import { getUnitShare, isLeading } from './units.ts';
import type { IconPath } from './iconPath.ts';
import type { Theme } from './theme.ts';
import type { BuffVfx } from './vfx.ts';
import { hashToFloat } from './rng.ts';
import type { Actor, Vec2, World } from './world.ts';

/** What a buildup leads to, in amounts that the outcome names itself, such as its damage. */
export type BuildUpOutcome = Readonly<Record<string, number>>;

/** Something that an actor has for a while, good or bad. */
export interface Buff {
    stacks: number;
    /** `Infinity` if it stays until it is taken away. */
    ticksLeft: number;
    /** The id of whoever gave it. */
    source: number;
    /** Health it will still give back, spread evenly over the time left. Only the server knows. */
    healing?: number;
    /** Its stacks, each with the time that they have left, see `BuffDef.stacksEndAlone`. Only the server knows. */
    parts?: readonly BuffPart[];
    /** What a buildup has gathered of what it leads to, see `fillBuildUp`. Only the server knows. */
    gathered?: BuildUpOutcome;
    /** Thorns that answer every hit of whoever has it, by the id of whoever lent them. Only the server knows. */
    lent?: Readonly<Record<number, LentThorns>>;
    /** Where its owner got it, if that matters. Only its owner's client hears about it. */
    from?: Vec2;
}

/** Each lender's run out on their own, however many share the buff. See `thorns.ts`. */
interface LentThorns {
    readonly thorns: number;
    readonly ticksLeft: number;
}

/** Stacks that were given together, and so end together. */
interface BuffPart {
    readonly stacks: number;
    readonly ticksLeft: number;
    /** The health it takes every second, for how many ticks in all, and for whom, see `BuffOptions.harm`. */
    readonly harm?: {
        readonly perSecond: number;
        readonly ticks: number;
        readonly source: number;
    };
}

/** Everything about a kind of buff, in one place. */
export interface BuffDef {
    // What players see. Without a name, it is hidden.
    name?: string;
    description?: string;
    /** Its name is marked in tooltips only where text marks it, as in `GlossaryEntry`. */
    onlyWhereMarked?: boolean;
    icon?: IconPath;
    theme?: Theme;
    vfx?: BuffVfx;
    /**
     * Its place in the list of our own buffs. Every stack is a card of its own, or all of them are a
     * bar that fills up, or a tile that fills up as a meter. The next card isn't in the hand yet,
     * and lies beside it.
     */
    tile?: 'card' | 'nextCard' | 'gauge' | 'meter';

    // The rules.
    /** How long it lasts, starting over when it is given again. Without this, it stays. */
    seconds?: number;
    /**
     * Once its time is up, it loses this many stacks a second rather than all of them at once. Its time starts
     * over when it is given again.
     */
    drains?: number;
    /** The same on players, if that differs. */
    secondsOnPlayers?: number;
    /** Its time is what counts as recent, so it lasts longer for those with `recentlyLonger`. */
    lastsRecently?: boolean;
    /** 1 if left out. */
    maxStacks?: number;
    /** So many more of what the class spends fit in as its owner's `resourceLimit` says. */
    isResource?: boolean;
    /**
     * Its stacks are how strong one giver makes it, so they don't add up. The strongest stays, and one as
     * strong lets its time start over. Of a barrier, any fills up what is left by what it brings.
     */
    strongestStays?: boolean;
    /**
     * Stacks last as long as each was given for, instead of all starting over with every new one, so that
     * they sink one after another. Past `maxStacks`, new ones take the place of the oldest.
     */
    stacksEndAlone?: boolean;
    /** Its stacks are finer than what players count, and this many are one of those. */
    stacksPerPoint?: number;
    /** Health lost per second, for every stack. */
    wear?: number;
    /** The same, as a share of this power that whoever gave it has at the moment. */
    wearBy?: { power: Power; share: number };
    /**
     * Hampers or harms whoever has it, so it counts as a condition, for what goes by how many someone
     * has or passes them on.
     */
    condition?: boolean;
    /**
     * A skill that whoever gave it uses where its owner is, once its time is up or its owner dies. It
     * knows the owner's buffs as its `stacks`, and needs `outlivesUser`.
     */
    burstsInto?: SkillName;
    // These multiply something about whoever has it, once for every stack.
    moveFactor?: number;
    /** How fast they use skills. */
    skillSpeed?: number;
    /** The damage of hits on them. */
    damageTaken?: number;
    /** The damage of their own hits. */
    damageDealt?: number;
    /** The same on top, only for skills that others are warned of, see `SkillDef.isWarned`. */
    warnedDealt?: number;
    healthFactor?: number;
    /** How large they are. */
    size?: number;
    /** Added to their maximum health for every stack, before it is multiplied. */
    healthAdded?: number;
    /** Added to their stats, once for every stack. */
    stats?: StatLine;
    /**
     * Damage that every stack adds to the next hit of their skills that lands, by type, which uses it up. It
     * grows with what increases their damage and with a critical hit, but not with their weapon or the skill.
     * Hits of items and strikes neither get it nor use it up.
     */
    nextHitDamage?: DamageAmounts;
    /** What their damage is made of while they have it, in place of `ActorDef.types`. */
    types?: DamageMix;
    /** Multiplies their armor, once for every stack. */
    armorFactor?: number;
    /** Makes them heavy, see `ActorDef.heavy`. */
    heavy?: boolean;
    /** What pushes then wear down, if it is more than what they have. Every stack adds its amount. */
    stamina?: StaminaDef;
    /**
     * Buffs that come with it, and how many stacks of each a whole unit gets, which its members share.
     * At least one each. For amounts that would otherwise count once for every member.
     */
    shared?: Readonly<Record<BuffName, number>>;
    /** Shows their label and health to everyone nearby, like the title of a boss. */
    titled?: boolean;
    /** What they drop when they die, as a key into `LootTable.ranks`. */
    loot?: string;
    /**
     * Uses a skill every so many seconds, on top of what they are doing. Of a unit, only the one that
     * leads does.
     */
    casts?: { skill: SkillName; every: number };
    /**
     * A skill used when they die, with the buffs they had. It needs `outlivesUser`. Of what it deals
     * and heals, each member of a unit has its share.
     */
    castsOnDeath?: SkillName;
    /** Whoever they summon gets as many of it, such as for being as strong as they are. */
    passesOn?: true;
    /** Whoever has it can't do anything, nor finish what they had only begun. */
    stuns?: boolean;
    /**
     * Whatever gives it only builds it up: 100 stacks of this buff are it. For whatever takes away control, which
     * everyone resists with their composure, see `composure.ts`.
     */
    builtUpBy?: BuffName;
    /**
     * What breaks out into it once full, see `fillBuildUp`. Unlike with `builtUpBy`, nothing resists that, and it
     * goes on filling while someone has this.
     */
    breaksOutOf?: BuffName;
    /** Players never get it, however much has built up. */
    sparesPlayers?: boolean;
    /** Holds whoever has it in place, so that something can knock them loose, see `releaseActor`. */
    holds?: boolean;
    /**
     * Decides what its owner does, in place of their own `think`, as long as it returns something.
     * Players still decide for themselves.
     */
    think?: Think;
    /** Ends once its owner is this far from where they got it. */
    tether?: number;
    /** Knows where its owner got it, so that a skill can bring them back, see `ReturnDef`. */
    remembersPlace?: boolean;
    /** Its time has run out. Clients replay this. */
    onEnd?(self: SelfContext): void;
    /** Whoever has it was hit, even if that killed them. */
    onHit?(ctx: BuffContext, hit: { amount: number; source: number }): void;
    /** Called four times a second while its owner lives, together with `wear`. */
    update?(ctx: BuffContext): void;
    /** Gone as soon as its owner evades, such as with a dodge roll. */
    shedByEvading?: boolean;
}

/**
 * Lets an actor change itself in ways that clients replay to predict their own player. So code that
 * gets this must go only by what it offers.
 */
export interface SelfContext {
    /** One of its stats, with everything that it wears. */
    statOf(stat: Exclude<StatName, PointStat>): number;
    stacksOf(buff: BuffName): number;
    give(buff: BuffName, stacks?: number): void;
    /** Takes away everything, unless told how much. */
    take(buff: BuffName, stacks?: number): void;
    /** From 0 to 1. The same for client and server. */
    random(): number;
}

/** What else a buff can do. Runs only on the server. */
export interface BuffContext {
    readonly self: Readonly<Actor>;
    /** The part of its health that is left, from 0 to 1. */
    readonly healthLeft: number;
    readonly maxHealth: number;
    /** Players never lose control for long, so effects that would lock them down stop short. */
    readonly isPlayer: boolean;
    /** Seconds since `update` was last called. */
    readonly step: number;
    stacksOf(buff: BuffName): number;
    /** Whoever gave it is the one who heals. */
    heal(actor: number, amount: number): void;
    /** Gives its owner a buff, or more stacks of one. */
    give(buff: BuffName, stacks?: number): void;
    /** Takes away everything, unless told how much. */
    take(buff: BuffName, stacks?: number): void;
    /** Its owner uses a skill on top of what they are doing, aimed at whoever has this id. */
    cast(skill: SkillName, at: number): void;
    /** Takes health from its owner without hitting, for whoever gave it this buff. Can kill. */
    wear(amount: number, buff: BuffName): void;
}

/** What someone without input does: what a buff makes them do, or go for a treat, or else what they want to. */
export const decide: Think = (world, content, actor, ground, role) => {
    for (const buff in actor.buffs) {
        const input = getBuffDef(content, buff).think?.(world, content, actor, ground, role);
        if (input) return input;
    }
    return (
        seekTreat(world, content, actor, ground) ??
        getActorDef(content, actor).think?.(world, content, actor, ground, role)
    );
};

/** Absorbs floating point error. */
const TINY = 1e-6;

interface BuffOptions {
    stacks?: number | undefined;
    healing?: Healing;
    thorns?: number | undefined;
    /** Health that this one takes in all, evenly over its time. For what `stacksEndAlone`. */
    harm?: number | undefined;
    /** So many times as long as usual. */
    lasts?: number;
    /** Added to `Buff.gathered`. */
    gathered?: BuildUpOutcome;
    /** The share of a buildup beyond what it takes that stays, see `getKeptBuildUp`. */
    kept?: number;
}

/** How much of what someone builds up beyond what it takes stays for the next time, from 0 to 1. */
export const getKeptBuildUp = (content: Content, giver: Actor): number =>
    Math.min(1, Math.max(0, getStats(content, giver).buildUpKept));

/** So many of the stacks that were too many stay. Never enough to fill it again at once. */
const keepOverflow = (surplus: number, kept: number): number =>
    Math.min(FULL_BUILD_UP - 1, Math.floor(Math.max(0, surplus) * kept + TINY));

/** Such a share of an outcome, on top of what there was. */
function addShare(
    had: BuildUpOutcome | undefined,
    full: BuildUpOutcome,
    share: number,
): BuildUpOutcome {
    const sum: Record<string, number> = { ...had };
    for (const [name, amount] of Object.entries(full))
        sum[name] = (sum[name] ?? 0) + amount * share;
    return sum;
}

/** The health that stacks of a buff take every second, by what `giver` has if it grows with that. */
function getStackWear(
    content: Content,
    name: BuffName,
    stacks: number,
    giver: Actor | undefined,
): number {
    const { wear = 0, wearBy } = getBuffDef(content, name);
    const grown = wearBy && giver ? wearBy.share * getPower(content, giver, wearBy.power) : 0;
    return (wear + grown) * stacks;
}

/** The health that a buff takes every second right now, given by `giver`. */
export const getWearPerSecond = (
    content: Content,
    name: BuffName,
    { stacks, parts = [] }: Buff,
    giver: Actor | undefined,
): number =>
    getStackWear(content, name, stacks, giver) +
    parts.reduce((sum, { harm }) => sum + (harm?.perSecond ?? 0), 0);

/** The health that a buff would still take, if nobody ended it. */
export const getHarmLeft = (buff: Buff | undefined): number =>
    (buff?.parts ?? []).reduce(
        (sum, { harm, ticksLeft }) => sum + ((harm?.perSecond ?? 0) * ticksLeft) / TICK_RATE,
        0,
    );

interface Outcome {
    buff: BuffName;
    /** Whether composure takes its share, see `BuffDef.builtUpBy`. */
    isResisted: boolean;
}

/** What each buildup leads to, by the buffs of a game. */
const outcomes = new WeakMap<object, Map<BuffName, Outcome>>();

function findOutcome({ buffs = {} }: Content, buff: BuffName): Outcome | undefined {
    let known = outcomes.get(buffs);
    if (!known) {
        known = new Map();
        for (const [name, { builtUpBy, breaksOutOf }] of Object.entries(buffs)) {
            if (builtUpBy !== undefined) known.set(builtUpBy, { buff: name, isResisted: true });
            if (breaksOutOf !== undefined)
                known.set(breaksOutOf, { buff: name, isResisted: false });
        }
        outcomes.set(buffs, known);
    }
    return known.get(buff);
}

/** What this buff leads to once it is full, if it is any kind of buildup. */
export const getOutcome = (content: Content, buff: BuffName): BuffName | undefined =>
    findOutcome(content, buff)?.buff;

/** What this buff builds up to, if it is a buildup of something that composure resists. */
function getBuildsUpTo(content: Content, buff: BuffName): BuffName | undefined {
    const outcome = findOutcome(content, buff);
    return outcome?.isResisted ? outcome.buff : undefined;
}

/**
 * Fills a buildup, whoever has added to it before. `full` is what would come of it if this filled all of it
 * alone, with everything that whoever does it has, such as the damage of their bleeding. Each adds the portion of
 * that which they fill, and once it is full, the sum is returned. So nobody's part depends on who comes last.
 * Beyond full, a `kept` share begins the next.
 */
export function fillBuildUp<Outcome extends BuildUpOutcome>(
    content: Content,
    actor: Actor,
    buff: BuffName,
    source: number,
    { amount, full, kept = 0 }: { amount: number; full: Outcome; kept?: number },
): Outcome | undefined {
    const { stacks: before = 0, gathered } = actor.buffs[buff] ?? {};
    const stacks = Math.max(1, Math.round(amount));
    const fill = (part: number) => {
        const options = { stacks: part, gathered: addShare({}, full, part / FULL_BUILD_UP) };
        applyBuff(content, actor, buff, source, options);
    };
    const room = FULL_BUILD_UP - before;
    if (stacks < room) {
        fill(stacks);
        return undefined;
    }
    takeBuff(actor, buff);
    const left = keepOverflow(stacks - room, kept);
    if (left > 0) fill(left);
    return addShare(gathered, full, room / FULL_BUILD_UP) as Outcome;
}

/**
 * Whether a buildup waits while whoever has it has what it leads to: nothing adds to it, and it doesn't run
 * out.
 */
export function isLocked(
    content: Content,
    { buffs }: Pick<Actor, 'buffs'>,
    buff: BuffName,
): boolean {
    const leads = getBuildsUpTo(content, buff);
    return leads !== undefined && leads in buffs;
}

/**
 * Brings someone closer to losing control: `buff` is what that is, such as being airborne, and it takes
 * `FULL_BUILD_UP` of what builds it up, less what their composure takes away. While they have it, nothing
 * more builds up, so that several at once count as one. A `kept` share of what was too much waits
 * until then, see `isLocked`. It lasts `power` times as long, by the part that each hit filled.
 */
export function buildUpTo(
    content: Content,
    actor: Actor,
    buff: BuffName,
    source: number,
    {
        amount = FULL_BUILD_UP,
        kept = 0,
        power = 1,
    }: { amount?: number; kept?: number; power?: number } = {},
): void {
    const { builtUpBy, sparesPlayers } = getBuffDef(content, buff);
    if (builtUpBy === undefined) throw new Error(`Nothing builds up to ${buff}`);
    if (buff in actor.buffs) return;
    if (sparesPlayers && getActorDef(content, actor).team === 'players') {
        applyBuff(content, actor, builtUpBy, source, { stacks: Math.max(1, Math.round(amount)) });
        return;
    }
    // Only what is more than usual is gathered, so that most of them carry nothing.
    const longer = { longer: power - 1 };
    const { stacks: before = 0, gathered } = actor.buffs[builtUpBy] ?? {};
    const fill = (stacks: number) =>
        applyBuff(content, actor, builtUpBy, source, {
            stacks,
            gathered: addShare({}, longer, stacks / FULL_BUILD_UP),
        });
    // Every attempt shows, also the first of someone who takes away all of it.
    const stacks = resistBuildUp(content, actor, buff, amount, before > 0 ? 0 : 1);
    if (before + stacks < FULL_BUILD_UP) {
        fill(stacks);
        return;
    }
    takeBuff(actor, builtUpBy);
    const left = keepOverflow(before + stacks - FULL_BUILD_UP, kept);
    if (left > 0) fill(left);
    const all = addShare(gathered, longer, (FULL_BUILD_UP - before) / FULL_BUILD_UP);
    applyBuff(content, actor, buff, source, { lasts: 1 + (all['longer'] ?? 0) });
    gainComposure(actor, buff);
}

/** Gives someone a buff, or builds it up if that is how they get it, see `BuffDef.builtUpBy`. */
export function giveBuff(
    content: Content,
    actor: Actor,
    buff: BuffName,
    source: number,
    options: BuffOptions = {},
): void {
    const buildsUpTo = getBuildsUpTo(content, buff);
    const { stacks: amount = 1, kept = 0 } = options;
    if (getBuffDef(content, buff).builtUpBy !== undefined)
        buildUpTo(content, actor, buff, source, { kept });
    // Whatever gives it, nothing gets past their composure.
    else if (buildsUpTo !== undefined)
        buildUpTo(content, actor, buildsUpTo, source, { amount, kept });
    else applyBuff(content, actor, buff, source, options);
}

function applyBuff(
    content: Content,
    actor: Actor,
    buff: BuffName,
    source: number,
    { stacks = 1, healing, thorns, harm, gathered = {}, lasts = 1 }: BuffOptions = {},
): void {
    const def = getBuffDef(content, buff);
    const isPlayers = getActorDef(content, actor).team === 'players';
    const seconds = (isPlayers ? def.secondsOnPlayers : undefined) ?? def.seconds;
    const { isResource = false, tether, remembersPlace, stats, stuns, shared = {} } = def;
    const maxStacks =
        (def.maxStacks ?? 1) + (isResource ? getStats(content, actor).resourceLimit : 0);
    const { strongestStays = false, stacksEndAlone = false, lastsRecently = false } = def;
    if (harm !== undefined && (!stacksEndAlone || seconds === undefined))
        throw new Error(`${buff} can't take health, as its stacks don't end on their own`);
    // Also what they were about to do.
    if (stuns && actor.action && !actor.action.executed) actor.action = null;
    const had = actor.buffs[buff];
    const isNew = !had;
    const before = had?.stacks ?? 0;
    // What was still to come isn't lost.
    const healingLeft = (had?.healing ?? 0) + (healing ? amountOf(healing) : 0);
    const after = Math.min(maxStacks, strongestStays ? Math.max(before, stacks) : before + stacks);
    // The barrier it adds comes full.
    if (actor.barrier && stats?.barrier) {
        const brought = strongestStays ? Math.min(after, stacks) : after - before;
        const left = actor.barrier.left + stats.barrier * brought;
        const room = getStats(content, actor).barrier + stats.barrier * (after - before);
        actor.barrier = {
            ...actor.barrier,
            left: strongestStays ? Math.max(actor.barrier.left, Math.min(room, left)) : left,
        };
    }
    if (strongestStays && stacks < before) return;
    const longer = lastsRecently ? getStats(content, actor).recentlyLonger : 0;
    const ticksLeft = seconds === undefined ? Infinity : (seconds * lasts + longer) * TICK_RATE;
    const given = Math.min(after, stacks);
    const lent =
        thorns === undefined ? had?.lent : { ...had?.lent, [source]: { thorns, ticksLeft } };
    const allGathered = addShare(had?.gathered, gathered, 1);
    actor.buffs = {
        ...actor.buffs,
        [buff]: {
            stacks: after,
            ticksLeft,
            ...(stacksEndAlone && {
                parts: [
                    ...keepNewest(had?.parts ?? [], after - given),
                    {
                        ...{ stacks: given, ticksLeft },
                        ...(harm !== undefined && {
                            harm: {
                                perSecond: (harm * TICK_RATE) / ticksLeft,
                                ticks: ticksLeft,
                                source,
                            },
                        }),
                    },
                ],
            }),
            source,
            ...(lent && { lent }),
            ...(Object.values(allGathered).some((amount) => amount !== 0) && {
                gathered: allGathered,
            }),
            ...(healingLeft > 0 && { healing: healingLeft }),
            ...((tether !== undefined || remembersPlace) && { from: { ...actor.position } }),
        },
    };
    if (!isNew) return;
    for (const [part, whole] of Object.entries(shared))
        giveBuff(content, actor, part, source, {
            stacks: Math.max(1, Math.round(whole * getUnitShare(actor))),
        });
}

/** The stacks of these parts one by one, with all the harm of each part in its first one, the worst first. */
const listStacks = (parts: readonly BuffPart[]): BuffPart[] =>
    parts
        .flatMap(({ stacks, ticksLeft, harm }) =>
            Array.from({ length: stacks }, (_, index) => ({
                ...{ stacks: 1, ticksLeft },
                ...(harm && index === 0 && { harm }),
            })),
        )
        .sort(compareStacks);

const getHarmOf = ({ harm, ticksLeft }: BuffPart) => (harm?.perSecond ?? 0) * ticksLeft;
const compareStacks = (a: BuffPart, b: BuffPart) =>
    getHarmOf(b) - getHarmOf(a) || b.ticksLeft - a.ticksLeft;

/** For each stack the worse of the two, the worst of one next to the worst of the other. The oldest come first. */
function mergeParts(had: readonly BuffPart[], copied: readonly BuffPart[]): BuffPart[] {
    const [own, others] = [listStacks(had), listStacks(copied)];
    return Array.from({ length: Math.max(own.length, others.length) }, (_, index) => {
        const [mine, other] = [own[index], others[index]];
        if (mine && (!other || compareStacks(mine, other) <= 0)) return mine;
        const { harm, ...rest } = other!;
        // It begins here and now, and does only what is left of it.
        return { ...rest, ...(harm && { harm: { ...harm, ticks: rest.ticksLeft } }) };
    }).sort((a, b) => a.ticksLeft - b.ticksLeft);
}

/**
 * Gives `to` a buff as `from` has it, with everything that it carries: who gave it, how long it still lasts, but no
 * longer than it usually would on them, and what it does until then. It isn't added to what they have of it already.
 * They end up with the worse of the two, so copying it again changes nothing. What composure resists only builds up by
 * the stacks that they lack.
 */
export function copyBuff(
    content: Content,
    from: Readonly<Pick<Actor, 'buffs'>>,
    to: Actor,
    buff: BuffName,
): void {
    const copied = from.buffs[buff];
    if (!copied) return;
    const { source } = copied;
    const had = to.buffs[buff];
    const { builtUpBy, stacksEndAlone = false, strongestStays = false } = getBuffDef(content, buff);
    const missing = copied.stacks - (had?.stacks ?? 0);
    if (builtUpBy !== undefined || getBuildsUpTo(content, buff) !== undefined) {
        if (missing > 0) giveBuff(content, to, buff, source, { stacks: missing });
        return;
    }
    const isWorse = missing > 0 || (missing === 0 && copied.ticksLeft > (had?.ticksLeft ?? 0));
    if (!isWorse && !stacksEndAlone) return;
    const healing = Math.max(0, (copied.healing ?? 0) - (had?.healing ?? 0));
    applyBuff(content, to, buff, source, {
        stacks: strongestStays ? copied.stacks : Math.max(0, missing),
        healing: asItIs(healing),
        gathered: addShare({}, copied.gathered ?? {}, Math.max(0, missing) / copied.stacks),
    });
    const given = to.buffs[buff];
    if (!given) return;
    const parts =
        stacksEndAlone && copied.parts
            ? keepNewest(mergeParts(had?.parts ?? [], copied.parts), given.stacks)
            : undefined;
    const lent = { ...had?.lent };
    for (const [id, one] of Object.entries(copied.lent ?? {}))
        if (one.thorns > (lent[Number(id)]?.thorns ?? 0)) lent[Number(id)] = one;
    const ticksLeft = parts
        ? Math.max(...parts.map((part) => part.ticksLeft))
        : Math.max(had?.ticksLeft ?? 0, Math.min(given.ticksLeft, copied.ticksLeft));
    to.buffs = {
        ...to.buffs,
        [buff]: {
            ...{ ...given, ticksLeft },
            ...(parts && { parts }),
            ...(Object.keys(lent).length > 0 && { lent }),
        },
    };
}

/** Whether something holds them in place, whatever it is. */
export const isHeld = (content: Content, { buffs }: Pick<Actor, 'buffs'>): boolean =>
    Object.keys(buffs).some((name) => getBuffDef(content, name).holds);

/** Takes away whatever holds them in place. */
export function releaseActor(content: Content, actor: Actor): void {
    for (const name of Object.keys(actor.buffs))
        if (getBuffDef(content, name).holds) takeBuff(actor, name);
}

export function takeBuff(actor: Actor, buff: BuffName, stacks = Infinity): void {
    const { [buff]: current, ...others } = actor.buffs;
    if (!current) return;
    const left = current.stacks - stacks;
    actor.buffs = left > 0 ? { ...others, [buff]: shrinkBuff(current, left) } : others;
}

/** A buff with only so many of its stacks. */
const shrinkBuff = (buff: Buff, stacks: number): Buff => ({
    ...buff,
    stacks,
    // As full as before on average, only less of it.
    ...(buff.gathered !== undefined && {
        gathered: addShare({}, buff.gathered, stacks / buff.stacks),
    }),
    ...(buff.parts && { parts: keepNewest(buff.parts, stacks) }),
});

export const createSelfContext = (content: Content, actor: Actor): SelfContext => ({
    statOf: (stat) => getStats(content, actor)[stat],
    stacksOf: (buff) => actor.buffs[buff]?.stacks ?? 0,
    give: (buff, stacks) => giveBuff(content, actor, buff, actor.id, { stacks }),
    take: (buff, stacks) => takeBuff(actor, buff, stacks),
    random() {
        actor.luck = (actor.luck + 1) | 0;
        return hashToFloat(actor.luck, actor.id);
    },
});

/** The newest of these stacks, this many. The oldest come first. */
function keepNewest(parts: readonly BuffPart[], stacks: number): BuffPart[] {
    const kept: BuffPart[] = [];
    let room = stacks;
    for (const part of parts.toReversed()) {
        if (room <= 0) break;
        kept.unshift({ ...part, stacks: Math.min(room, part.stacks) });
        room -= part.stacks;
    }
    return kept;
}

/** A buff a tick later, without the stacks that ended. */
function ageBuff(buff: Buff, { drains }: Pick<BuffDef, 'drains'>): Buff {
    const ticksLeft = buff.ticksLeft - 1;
    // One stack after another, each with a little time of its own.
    if (drains !== undefined && ticksLeft <= TINY) {
        const each = TICK_RATE / drains;
        const lost = Math.floor((TINY - ticksLeft) / each) + 1;
        if (lost < buff.stacks)
            return { ...shrinkBuff(buff, buff.stacks - lost), ticksLeft: ticksLeft + lost * each };
    }
    const lent = buff.lent && {
        lent: Object.fromEntries(
            Object.entries(buff.lent)
                .map(([id, one]) => [id, { ...one, ticksLeft: one.ticksLeft - 1 }] as const)
                .filter(([, one]) => one.ticksLeft > TINY),
        ),
    };
    if (!buff.parts) return { ...buff, ticksLeft, ...lent };
    const parts = buff.parts
        .map((part) => ({ ...part, ticksLeft: part.ticksLeft - 1 }))
        .filter((part) => part.ticksLeft > TINY);
    const stacks = parts.reduce((sum, one) => sum + one.stacks, 0);
    return { ...buff, ticksLeft, ...lent, parts, stacks };
}

/** Lets time pass for an actor's buffs, and for what its definition does on its own. */
export function updateBuffs(content: Content, actor: Actor): void {
    settleComposure(actor);
    const current = Object.entries(actor.buffs);
    if (current.length > 0) {
        const aged = current.map(
            ([name, buff]) =>
                [
                    name,
                    isLocked(content, actor, name)
                        ? buff
                        : ageBuff(buff, getBuffDef(content, name)),
                ] as const,
        );
        actor.buffs = Object.fromEntries(aged.filter(([, { ticksLeft }]) => ticksLeft > TINY));
        for (const [name, { ticksLeft }] of aged) {
            if (ticksLeft > TINY) continue;
            const def = getBuffDef(content, name);
            if (def.onEnd) def.onEnd(createSelfContext(content, actor));
        }
    }
    const def = getActorDef(content, actor);
    if (def.updateSelf) def.updateSelf(createSelfContext(content, actor));
}

/** How often lasting damage is dealt. */
const WEAR_TICKS = TICK_RATE / 4;

/** What buffs do to others, or with the help of others. Only the server decides about that. */
export function createBuffEffects(
    content: Content,
    world: World,
    combat: () => Combat,
    /**
     * Uses a skill on top of what its user is doing, with the buffs that it should know of, and this
     * share of what it deals and heals.
     */
    cast: (
        user: Actor,
        skill: SkillName,
        buffs: Actor['buffs'],
        options?: { share?: number; at?: Vec2; from?: Vec2 },
    ) => void,
    attempt: Attempt,
) {
    const findActor = (id: number) => world.actors.find((other) => other.id === id);
    /** What someone has just lost goes off, for whoever gave it to them. */
    const burst = (owner: Actor, name: string, had: Actor['buffs']) => {
        const { burstsInto } = getBuffDef(content, name);
        const giver = findActor(had[name]?.source ?? -1);
        if (burstsInto === undefined || !giver) return;
        // Whoever gave it may be anywhere by now, also behind a wall.
        const at = { ...owner.position };
        cast(giver, burstsInto, had, { at, from: at });
    };
    const contextOf = (actor: Actor, name: string): BuffContext => {
        const maxHealth = getMaxHealth(content, actor);
        return {
            self: actor,
            healthLeft: actor.health / maxHealth,
            maxHealth,
            isPlayer: getActorDef(content, actor).team === 'players',
            step: WEAR_TICKS / TICK_RATE,
            stacksOf: (buff) => actor.buffs[buff]?.stacks ?? 0,
            give: (buff, stacks) => giveBuff(content, actor, buff, actor.id, { stacks }),
            take: (buff, stacks) => takeBuff(actor, buff, stacks),
            cast(skill, at) {
                const target = findActor(at);
                if (target) cast(actor, skill, actor.buffs, { at: { ...target.position } });
            },
            wear(amount, buff) {
                const source = actor.buffs[buff]?.source ?? actor.id;
                if (amount > 0) combat().wear(actor, amount, source);
            },
            heal(id, amount) {
                const target = findActor(id);
                const giver = findActor(actor.buffs[name]?.source ?? actor.id);
                if (!target) return;
                combat().heal(
                    target,
                    giver ? countHealing(content, giver, amount) : asItIs(amount),
                );
            },
        };
    };
    return {
        /** Call once per tick for those who can act. Not everyone does it on the same one. */
        cast(actor: Actor): void {
            for (const name in actor.buffs) {
                const { casts } = getBuffDef(content, name);
                if (!casts) continue;
                const isDue =
                    (world.tick + actor.id * 7) % Math.round(casts.every * TICK_RATE) === 0;
                if (isDue && isLeading(world, actor)) cast(actor, casts.skill, actor.buffs);
            }
        },
        /** Someone died, who had these buffs. */
        died(actor: Actor, had: Actor['buffs']): void {
            for (const name in had) {
                const { castsOnDeath } = getBuffDef(content, name);
                if (castsOnDeath !== undefined)
                    cast(actor, castsOnDeath, had, { share: getUnitShare(actor) });
                burst(actor, name, had);
            }
        },
        hit(actor: Actor, hit: { amount: number; source: number }): void {
            for (const name of Object.keys(actor.buffs)) {
                const def = getBuffDef(content, name);
                attempt(() => def.onHit?.(contextOf(actor, name), hit));
            }
        },
        /** Call once per tick. Not everyone loses or gains health on the same one. */
        update(actor: Actor): void {
            for (const name of Object.keys(actor.buffs)) {
                if (getBuffDef(content, name).shedByEvading && isEvading(content, actor))
                    takeBuff(actor, name);
            }
            for (const [name, { from }] of Object.entries(actor.buffs)) {
                const { tether } = getBuffDef(content, name);
                if (!from || tether === undefined) continue;
                const { x, y } = actor.position;
                if (Math.hypot(x - from.x, y - from.y) > tether) takeBuff(actor, name);
            }
            for (const [name, { ticksLeft }] of Object.entries(actor.buffs)) {
                if (getBuffDef(content, name).burstsInto === undefined || ticksLeft > 1) continue;
                const had = actor.buffs;
                takeBuff(actor, name);
                burst(actor, name, had);
            }
            if ((world.tick + actor.id) % WEAR_TICKS !== 0) return;
            for (const name of Object.keys(actor.buffs)) {
                const def = getBuffDef(content, name);
                if (actor.health > 0) attempt(() => def.update?.(contextOf(actor, name)));
            }
            for (const [name, buff] of Object.entries(actor.buffs)) {
                // One of these may have just killed them, and that took all the others.
                if (actor.health <= 0) break;
                const { stacks, source, healing = 0, ticksLeft } = buff;
                if (healing > 0) {
                    const now = healing * Math.min(1, WEAR_TICKS / ticksLeft);
                    actor.buffs = { ...actor.buffs, [name]: { ...buff, healing: healing - now } };
                    combat().heal(actor, asItIs(now));
                }
                const { wearBy } = getBuffDef(content, name);
                const giver = wearBy && findActor(source);
                const lost = (getStackWear(content, name, stacks, giver) * WEAR_TICKS) / TICK_RATE;
                if (lost > 0) combat().wear(actor, lost, source);
                // Each for whoever caused it, so that the credit is theirs.
                for (const { harm, ticksLeft: rest } of buff.parts ?? [])
                    if (harm) {
                        // Until the next time, and the first time also since it began.
                        const since = harm.ticks - rest;
                        const ticks = Math.min(WEAR_TICKS, rest) + (since < WEAR_TICKS ? since : 0);
                        const amount = (harm.perSecond * ticks) / TICK_RATE;
                        combat().wear(actor, amount, harm.source);
                    }
            }
        },
    };
}
