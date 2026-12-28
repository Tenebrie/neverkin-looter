import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getBagFilled } from './inventory.ts';
import type { ItemContext, ItemReactions } from './itemReactions.ts';
import type { AffixState, Item, ItemDef, ItemState, RolledAffix } from './items.ts';
import { getItemDef } from './items.ts';
import type { ActorKind, BuffName } from './names.ts';
import { getPowerFactor } from './powerCurve.ts';
import type { Rng } from './rng.ts';
import { getNextFloat } from './rng.ts';
import type { DamageMix, DamageType, StatLine, Stats } from './stats.ts';
import { DAMAGE_TYPES } from './stats.ts';
import { getItemTags, hasTag } from './itemTags.ts';
import type { Actor, World } from './world.ts';

// Rarity, affixes and what they remember. The affixes themselves live in content.

/**
 * A prefix is a mechanic: what the wearer's hits carry, or how it answers. A suffix is a habit: a
 * condition or a small behaviour.
 */
export type AffixKind = 'prefix' | 'suffix';

/** A step of what an affix can roll: whole numbers between its limits, on items from a level on. */
export interface AffixTier {
    level: number;
    min: number;
    max: number;
}

/** What follows from nothing but what the wearer has on. */
export interface WornState {
    /** Whether it holds one weapon in one hand, and nothing in the other. */
    isSingleWielding: boolean;
    /** Whether it holds no weapon in any hand. */
    isUnarmed: boolean;
}

/**
 * What the conditions of affixes go by: the wearer as it is now. How far each word goes is in
 * `Content.words`, and stats of the wearer may stretch it.
 */
export interface WearerState extends WornState {
    /** Its health goes by its maximum before conditions add to it. */
    isOnLowHealth: boolean;
    isOnFullHealth: boolean;
    isStationary: boolean;
    isMoving: boolean;
    /** Seconds since its last dodge. Infinite if that was long ago. */
    sinceDodge: number;
    /** The part of its bag's cells that something lies in, from 0 to 1. What is in the hand doesn't count. */
    bagFilled: number;
    /** Whether someone else on its side is in its presence, see `Content.presence`. */
    isInGroup: boolean;
}

/**
 * Affix Power: a share more of the values of other affixes, on this item or on what is worn in some
 * slots, as in `SlotDef.takes`. Affixes that give it are never raised themselves.
 */
export interface AffixPower {
    /** Such as `{power} [[Affix Power]] for this item`, a line in tooltips. */
    text: string;
    to: 'thisItem' | readonly string[];
    /** 0.5 for half as much again. */
    share(value: number): number;
}

/** Stats that hold only while something about the wearer does. */
export interface AffixCondition<State extends AffixState> {
    /** Such as `{stat} while [[stationary]]`, a line in tooltips for each of its stats. */
    text: string;
    holds(wearer: WearerState, state: Readonly<State>): boolean;
    stats(value: number, state: Readonly<State>): StatLine;
}

/**
 * Stats for each hit that lands within `seconds` of a dodge, of skills used after it. Hits of skills
 * used before the dodge, and those of items and strikes, don't get them. Whether the hit is critical is rolled after them, so precision
 * and ferocity count too.
 */
export interface AfterDodge {
    /** Such as `{stat} for 1.5 s after dodging`, a line in tooltips for each of its stats. */
    text: string;
    seconds: number;
    stats(value: number): StatLine;
}

/** What the stats of affixes for a single hit go by: its target as the hit lands. */
export interface TargetState {
    /** How many damage types' statuses it has, see `DamageTypeDef.statuses`. */
    statuses: number;
    /** Whether it has any of this buff. */
    has(buff: BuffName): boolean;
}

/**
 * Stats that count only between the wearer and an enemy for whom something holds, decided as a hit
 * lands, before its critical roll: for hits of the wearer's skills on them, which those of items and
 * strikes don't get, and with armor, resistances and thorns, for their hits on the wearer.
 */
export interface Against {
    /** Such as `{stat} against [[Burning]] enemies`, a line in tooltips for each stat. */
    text: string;
    holds(target: TargetState): boolean;
    stats(value: number): StatLine;
}

/** What an amount comes to with this much Affix Power, in whole numbers, as they are easier to compare. */
export const raiseValue = (rolled: number, power: number): number =>
    power === 0 ? rolled : Math.max(1, Math.round(rolled * (1 + power)));

/** What an affix can see and do when it reacts: what an item can, and what it rolled. */
export interface AffixContext<State extends AffixState> extends ItemContext {
    readonly value: number;
    /** What it remembers, to read and change as it likes. The engine keeps, saves and sends it. */
    readonly state: State;
}

type ReactionArgs<Name extends keyof ItemReactions> =
    Parameters<NonNullable<ItemReactions[Name]>> extends [ItemContext, ...infer Rest]
        ? Rest
        : never;

/** What an affix reacts to, as an item does, see `ItemReactions`. */
export type AffixReactions<State extends AffixState> = {
    [Name in keyof ItemReactions]?: (ctx: AffixContext<State>, ...args: ReactionArgs<Name>) => void;
};

/** What an affix asks of an item: nothing, or at least one of these tags, see `getItemTags`. */
export type SlotRule<Tag extends string = string> = 'any' | readonly [Tag, ...Tag[]];

/**
 * What an affix changes about the item it is on: tags that it adds, and the type that a weapon deals on
 * its own. At least one of them.
 */
export type Alteration<Tag extends string = string> =
    | { tags: readonly [Tag, ...Tag[]]; weakType?: DamageType }
    | { tags?: never; weakType: DamageType };

/** What an affix or an implicit does for whoever wears its item. */
export interface AffixEffects<State extends AffixState = AffixState> {
    /**
     * What has to be true of what the wearer has on for it to do anything at all: its stats, its
     * reactions and its Affix Power. Its lines in tooltips are dimmed while it isn't.
     */
    needs?(worn: WornState): boolean;
    /**
     * What it always adds to the wearer, from its value. That has the Affix Power it gets in it already, so `power`
     * is only for amounts that don't go by it, such as move speed next to a value that grows. See `raiseValue`.
     */
    stats?(value: number, state: Readonly<State>, power: number): StatLine;
    /** What it gives whoever rides on the wearer, whose speed is `pace` times as fast as usual. */
    forRider?(value: number, mount: { readonly pace: number }): StatLine;
    /** What it adds only while something holds. */
    when?: AffixCondition<State>;
    /** What it adds to hits soon after a dodge. */
    afterDodge?: AfterDodge;
    /** What it adds against some enemies. */
    against?: Against;
    /**
     * What it aligns the wearer with, next to what items do, see `ItemDef.types`.
     */
    types?(value: number): DamageMix;
    /** What its tooltip says, where its stats don't say it all, such as for reactions. */
    describe?(value: number): string;
    /** What is too small for its lines, such as how often it happens. Shows with the names of affixes. */
    details?: string;
    /**
     * Buffs it gives its wearer that go as soon as it does nothing any more, such as with its item. If the
     * strongest of one stays, see `BuffDef.strongestStays`, its stacks are the affix's value.
     */
    ownBuffs?: readonly BuffName[];
    /**
     * What it remembers, with the values it starts from: plain values, which the engine keeps on
     * the item and saves with the world. Stats that read it are worked out again whenever it
     * changes. Only `react` changes it, and only the server knows it.
     */
    state?: State;
    /**
     * What it remembers is forgotten when the item is taken off, when what it needs is gone, see `needs`,
     * when its wearer dies, and when a world is loaded.
     */
    transient?: boolean;
    react?: AffixReactions<State>;
}

/**
 * Everything about an affix. The simulation knows none of them by name. Content says which `Slot`s and
 * `Tag`s it has.
 */
export interface AffixDef<
    State extends AffixState = AffixState,
    Slot extends string = string,
    Tag extends string = string,
> extends AffixEffects<State> {
    /** Its word in the item's name, such as `Honed` or `of the Sidestep`. */
    name: string;
    kind: AffixKind;
    /** An item has one of each family at most. Its members are choices of equal worth. */
    family: string;
    /**
     * What it rolls on, as in `ItemDef.wornOn`, and what it asks of an item there. Each slot stands for
     * itself, so that `{ weapon: ['sword', 'rapier'], hands: 'any' }` is on every pair of gloves. Empty for what
     * only belongs to some item, such as a unique, which has it as `ItemDef.inherent`. That takes no tag.
     */
    rollsOn: Readonly<Partial<Record<Slot, SlotRule<Tag>>>>;
    /** On what it rolls on, the first prefix is always one of its family. */
    guaranteed?: boolean;
    /**
     * The class that it is for. It only rolls on what is made for a player of that class, see `openFor`, and
     * does nothing for others.
     */
    onlyFor?: ActorKind;
    /** Nothing rolls it. Items that have it keep it, and it works on them as ever. */
    shelved?: true;
    /** The Affix Power it gives, see `listWornAffixes`. */
    power?: readonly AffixPower[];
    /**
     * What it changes about its item, see `getAlteredDef`. It rolls before the others, which then go by
     * the item as it is with it.
     */
    alters?: Alteration<Tag>;
    /**
     * What it can roll, from the worst to the best, each better than all of the one before. Items have those that
     * their level has opened, see `listTiers`.
     */
    tiers: readonly AffixTier[];
    /**
     * It gives an amount, such as armor or health. Then `tiers` has only one, from the worst to the best roll of
     * its first level, and all others follow from it along `getPowerFactor`. Percentages, durations, distances and counts don't grow.
     */
    grows?: boolean;
}

/**
 * What one piece of an outfit does while its wearer has enough others of that outfit on, see `OTHER_PIECES`.
 * It belongs to the base, so it doesn't roll, count towards rarity or get Affix Power.
 */
export interface ImplicitDef<State extends AffixState = AffixState> extends AffixEffects<State> {
    /** Whose it is, where something lists what gives a stat. */
    name: string;
    // What only affixes have.
    power?: never;
    alters?: never;
    grows?: never;
    onlyFor?: never;
}

/** What something worn can have that does something, and is known by an id. */
export type WornEffectDef = AffixDef | ImplicitDef;

/** Defines an affix, with a type of its own for what it remembers. */
export const defineAffix = <State extends AffixState = AffixState>(def: AffixDef<State>) =>
    def as unknown as AffixDef;

export function getAffixDef(content: Content, id: string): AffixDef {
    const def = content.affixes?.[id];
    if (!def) throw new Error(`Unknown affix: ${id}`);
    return def;
}

/** Whether two affixes are of one family, whose members can turn into each other, see `listTurns`. */
export const isSameFamily = (
    a: Pick<AffixDef, 'family' | 'kind'>,
    b: Pick<AffixDef, 'family' | 'kind'>,
): boolean => a.family === b.family && a.kind === b.kind;

/** Affixes that content lacks and that were warned about. */
const missing = new Set<string>();
/** The simulation has no console of its own, but whatever runs it has. */
const { console: host } = globalThis as { console?: { warn(message: string): void } };

/**
 * An affix that an item rolled, or nothing if content lacks it, such as one renamed since a world
 * was saved. Whatever goes by affixes leaves those out. Each one is warned about once.
 */
export function findAffixDef(content: Content, id: string): AffixDef | undefined {
    const def = content.affixes?.[id];
    if (def || missing.has(id)) return def;
    missing.add(id);
    host?.warn(`Unknown affix, left out: ${id}`);
    return undefined;
}

/** An affix or an implicit, by its id, as `findAffixDef` finds affixes. */
export const findWornEffect = (content: Content, id: string): WornEffectDef | undefined =>
    content.implicits?.[id] ?? findAffixDef(content, id);

/** Whether what it remembers is forgotten when it stops doing anything, see `AffixEffects.transient`. */
export const isTransient = ({ affixes, implicits }: Content, id: string): boolean =>
    (implicits?.[id] ?? affixes?.[id])?.transient === true;

/**
 * How many affixes an item has decides its rarity. Rarity is never stored, so this is the one place
 * that says it.
 */
export type Rarity = 'common' | 'magic' | 'rare' | 'legendary';

/** How many affixes each rarity has, and how many of each kind at most. */
export const RARITIES: Readonly<Record<Rarity, { least: number; most: number; ofEach: number }>> = {
    common: { least: 0, most: 0, ofEach: 0 },
    magic: { least: 1, most: 2, ofEach: 1 },
    rare: { least: 3, most: 4, ofEach: 2 },
    legendary: { least: 5, most: 6, ofEach: 3 },
};

export const getRarity = (item: Pick<Item, 'affixes'>): Rarity =>
    getRarityFor(item.affixes?.length ?? 0);

/** The rarity of an item with so many affixes. */
export function getRarityFor(count: number): Rarity {
    if (count >= RARITIES.legendary.least) return 'legendary';
    if (count >= RARITIES.rare.least) return 'rare';
    return count >= RARITIES.magic.least ? 'magic' : 'common';
}

/** A unique has an effect of its own on top of its affixes, whatever their count, or says that it is one. */
export const isUnique = ({
    unique,
    react,
    seat,
    buys,
    turnsInto,
}: Pick<ItemDef, 'unique' | 'react' | 'seat' | 'buys' | 'turnsInto'>): boolean =>
    unique === true ||
    react !== undefined ||
    seat !== undefined ||
    buys !== undefined ||
    turnsInto !== undefined;

/**
 * What an item is called. Rares and better have a name of their own, and their kind's after it.
 * Magic items have their affixes' words around their kind's name, and uniques keep theirs.
 */
export function getItemName(content: Content, item: Item): { name: string; kind?: string } {
    const def = getItemDef(content, item.kind);
    if (isUnique(def)) return { name: def.name };
    if (item.name !== undefined) return { name: item.name, kind: def.name };
    const words = (kind: AffixKind) =>
        (item.affixes ?? []).flatMap(({ id }) => {
            const affix = findAffixDef(content, id);
            return affix?.kind === kind ? [affix.name] : [];
        });
    return { name: [...words('prefix'), def.name, ...words('suffix')].join(' ') };
}

/** Words for the names of rares: a first word for any item, and a second by what it is worn on. */
export interface RareNames {
    first: readonly string[];
    second: Readonly<Record<string, readonly string[]>>;
}

const wornOnOf = (def: Pick<ItemDef, 'wornOn'>): readonly string[] => [def.wornOn].flat();

/** What an affix rolls by. */
type Rolling = Pick<AffixDef, 'tiers' | 'grows'>;

/** An item only has the best so many of the tiers that its level opens. */
const MOST_TIERS = 5;
/** How many tiers an affix that grows has from its first level on. */
const FIRST_TIERS = 3;
/** Each tier after those is as much better than the last as this many levels make it. */
const LEVELS_PER_TIER = 2;
/** So many of those open one level after another, ahead of the curve, and the others follow it. */
const EARLY_TIERS = 4;
/** How likely each tier is next to the others, from the worst that an item can have. In percent if it can have all. */
export type TierOdds = readonly [number, number, number, number, number];
/** The usual ones, wherever nothing else is said. */
export const TIER_ODDS: TierOdds = [35, 30, 20, 10, 5];

/** How many levels after the first the tier opens that is `step` tiers above the first ones. */
const getOpening = (step: number): number =>
    Math.min(step, EARLY_TIERS) + Math.max(0, step - EARLY_TIERS) * LEVELS_PER_TIER;

/**
 * The tiers of an affix that grows, up to an item level. The first ones go evenly from its worst roll to its
 * best. From then on the middle one of five keeps up with the curve, and the best is ahead of it.
 */
function growTiers({ level: from, min, max }: AffixTier, level: number): AffixTier[] {
    if (level < from) return [];
    const ends = Array.from({ length: FIRST_TIERS }, (_, index) => ({
        level: from,
        max: Math.round(min + ((max - min) * index) / (FIRST_TIERS - 1)),
    }));
    for (let step = 1; from + getOpening(step) <= level; step++)
        ends.push({
            level: from + getOpening(step),
            max: Math.round(max * getPowerFactor(1 + step * LEVELS_PER_TIER)),
        });
    const tiers: AffixTier[] = [];
    for (const end of ends) {
        const below = tiers.at(-1)?.max;
        // Small amounts can be the same in whole numbers.
        if (below !== undefined && end.max <= below) continue;
        tiers.push({ ...end, min: below === undefined ? end.max : below + 1 });
    }
    return tiers;
}

/** Every tier that an affix has had up to this level, the best first. */
function listOpenTiers({ tiers, grows = false }: Rolling, level: number): AffixTier[] {
    const [first] = tiers;
    const all = grows && first ? growTiers(first, level) : tiers;
    return all.filter((tier) => tier.level <= level).toReversed();
}

/** The tiers that an affix can have on an item of this level, the best first: T1, T2 and so on. */
export const listTiers = (def: Rolling, level: number): AffixTier[] =>
    listOpenTiers(def, level).slice(0, MOST_TIERS);

/** The least and the most that an affix can roll on an item of this level, in any tier or in one, if it rolls at all. */
export function getRollRange(
    def: Rolling,
    level: number,
    rank?: number,
): Pick<AffixTier, 'min' | 'max'> | undefined {
    const all = listTiers(def, level);
    const tiers = rank === undefined ? all : all.slice(rank - 1, rank);
    const [best, worst] = [tiers[0], tiers.at(-1)];
    return best && worst && { min: worst.min, max: best.max };
}

/** Which tier a value is of on an item of this level, 1 for the best. As they never overlap, no item stores it. */
export function findTier(
    def: Rolling,
    level: number,
    value: number,
): { rank: number; tier: AffixTier; count: number } | undefined {
    const tiers = listTiers(def, level);
    const index = tiers.findIndex(({ min }) => value >= min);
    const at = index < 0 ? tiers.length - 1 : index;
    const tier = tiers[at];
    return tier && { rank: at + 1, tier, count: tiers.length };
}

/**
 * How many tiers a value is below the best of this level, also if no item of that level could have it any more. So
 * rolls on items of different levels compare. Undefined for an affix with only one tier, of which none is higher.
 */
export function countTiersBelowBest(
    def: Rolling,
    level: number,
    value: number,
): number | undefined {
    const tiers = listOpenTiers(def, level);
    if (tiers.length < 2) return undefined;
    const index = tiers.findIndex(({ min }) => value >= min);
    return index < 0 ? tiers.length - 1 : index;
}

/** Rolls a value within a tier, which is given by its rank, or else rolled first by these odds. */
export function rollValue(
    def: Rolling,
    level: number,
    rng: Rng,
    tier: number | TierOdds = TIER_ODDS,
): number {
    const [rank, odds] = typeof tier === 'number' ? [tier, TIER_ODDS] : [undefined, tier];
    const all = listTiers(def, level);
    const tiers = rank === undefined ? all : all.slice(rank - 1, rank);
    const weights = odds.slice(0, tiers.length).toReversed();
    let left = tiers.length > 1 ? getNextFloat(rng) * weights.reduce((a, b) => a + b, 0) : 0;
    const rolled = tiers.find((_, index) => (left -= weights[index] ?? 0) < 0) ?? tiers.at(-1);
    if (!rolled) throw new Error(`Nothing to roll at level ${level}`);
    return rolled.min + Math.floor(getNextFloat(rng) * (rolled.max - rolled.min + 1));
}

/** Whether an affix can be on a kind of item at all, whatever its level: in any slot that it is worn on. */
export const canRollOn = (
    { rollsOn }: Pick<AffixDef, 'rollsOn'>,
    def: Pick<ItemDef, 'wornOn' | 'weapon' | 'tags' | 'weakType' | 'fills'>,
): boolean =>
    Object.entries(rollsOn).some(
        ([slot, rule = 'any']) =>
            wornOnOf(def).includes(slot) &&
            (rule === 'any' || rule.some((tag) => hasTag(def, tag))),
    );

/** Whether a kind of item can have an affix: one that rolls on it, or one of its own, see `ItemDef.inherent`. */
export const canHave = (
    def: Pick<ItemDef, 'wornOn' | 'weapon' | 'tags' | 'weakType' | 'fills' | 'inherent'>,
    id: string,
    affix: Pick<AffixDef, 'rollsOn'>,
): boolean => def.inherent?.includes(id) === true || canRollOn(affix, def);

/** What an affix rolls on in words, such as `weapon (sword or rapier), hands`. */
export const describeRollsOn = (
    rollsOn: AffixDef['rollsOn'],
    getName: (slotOrTag: string) => string = String,
): string =>
    Object.entries(rollsOn)
        .map(([slot, rule = 'any']) =>
            rule === 'any'
                ? getName(slot)
                : `${getName(slot)} (${rule.map((tag) => getName(tag)).join(' or ')})`,
        )
        .join(', ');

/** Whether all that an affix would change about an item is its weak type, which it has already. */
export const altersNothing = (
    { alters }: Pick<AffixDef, 'alters'>,
    { weakType }: Pick<ItemDef, 'weakType'>,
): boolean => alters !== undefined && alters.tags === undefined && alters.weakType === weakType;

/** Every affix that a kind of item can roll at some level, with its id. All rolling and counting asks this. */
export const listAffixesFor = (
    { affixes = {} }: Pick<Content, 'affixes'>,
    def: ItemDef,
): [id: string, affix: AffixDef][] =>
    Object.entries(affixes).filter(
        ([id, affix]) => !affix.shelved && canHave(def, id, affix) && !altersNothing(affix, def),
    );

/** Those that can roll now. Those for one class only do in what `openFor` returns, so that none slips through. */
export const listRollable = (
    content: Pick<Content, 'affixes'>,
    def: ItemDef,
): [id: string, affix: AffixDef][] =>
    listAffixesFor(content, def).filter(([, { onlyFor }]) => onlyFor === undefined);

const openCache = new WeakMap<Content, Map<ActorKind | undefined, Content>>();

/**
 * The content to roll and craft with for a player of a class: the affixes that are only for that class roll as
 * any other. Without a class, those of every class do, as development tools want it.
 */
export function openFor(content: Content, who?: ActorKind): Content {
    const byClass = openCache.get(content) ?? new Map<ActorKind | undefined, Content>();
    openCache.set(content, byClass);
    const known = byClass.get(who);
    if (known) return known;
    const open = ({ onlyFor, ...affix }: AffixDef): AffixDef =>
        onlyFor === undefined || who === undefined || onlyFor === who
            ? affix
            : { ...affix, onlyFor };
    const affixes = Object.fromEntries(
        Object.entries(content.affixes ?? {}).map(([id, affix]) => [id, open(affix)]),
    );
    const opened = { ...content, affixes };
    byClass.set(who, opened);
    return opened;
}

/** Whether an affix does anything for a wearer of a class with this on. */
export const isActive = (
    { onlyFor, needs }: Pick<AffixDef, 'onlyFor' | 'needs'>,
    kind: ActorKind,
    worn: WornState,
): boolean => (onlyFor === undefined || onlyFor === kind) && (needs?.(worn) ?? true);

/** A kind of item as it is with an affix on it, see `AffixDef.alters`. */
export function alterDef(def: ItemDef, { alters }: Pick<AffixDef, 'alters'>): ItemDef {
    if (!alters) return def;
    const { tags = [], weakType } = alters;
    const had = getItemTags(def);
    const added = tags.filter((tag) => !had.includes(tag));
    return {
        ...def,
        ...(added.length > 0 && { tags: [...(def.tags ?? []), ...added] }),
        // Only a weapon deals anything on its own.
        ...(weakType !== undefined && def.weapon && { weakType }),
    };
}

/**
 * What an item is with everything that its affixes change about it. The one place that says so: the
 * types that it deals and its tooltip go by this. Which skills it is for goes by its kind alone.
 */
export const getAlteredDef = (
    content: Content,
    { kind, affixes = [] }: Pick<Item, 'kind' | 'affixes'>,
): ItemDef =>
    affixes.reduce(
        (def, { id }) => alterDef(def, findAffixDef(content, id) ?? {}),
        getItemDef(content, kind),
    );

interface Rolled {
    affix: AffixDef;
    rolled: RolledAffix;
}

/**
 * Rolls a new item of a kind: its affixes and their values, and a name for rares and better. The
 * same random numbers roll the same item. With fewer affixes for its slot than its rarity asks for,
 * it gets as many as there are. `full` gives it as many as its rarity allows, of each kind: a
 * legendary 3 prefixes and 3 suffixes. `wanted` affixes, by id, take the place of random ones; those
 * that its slot, level or rarity has no room for are left out. `tierOdds` are for the tiers of all of them.
 *
 * If one of its affixes alters it, that one stays, and all others roll again for what the item is by
 * then. So how often an item is altered doesn't depend on what that leads to.
 */
export function rollItem(
    content: Content,
    kind: string,
    level: number,
    askedRarity: Rarity,
    rng: Rng,
    {
        affixCount,
        wanted: asksFor = [],
        tierOdds = TIER_ODDS,
    }: { affixCount?: number; wanted?: readonly string[]; tierOdds?: TierOdds } = {},
): Omit<Item, 'id'> {
    const def = getItemDef(content, kind);
    const { inherent = [] } = def;
    const wanted = [...new Set([...inherent, ...asksFor])];
    // What it always has makes it at least so rare.
    const rarity =
        RARITIES[askedRarity].most < inherent.length ? getRarityFor(inherent.length) : askedRarity;
    // They are all alike, so that they stack.
    if (def.memento) return { kind };
    const random = (count: number) => Math.min(count - 1, Math.floor(getNextFloat(rng) * count));
    const pick = <T>(list: readonly T[]): T | undefined =>
        list.length === 0 ? undefined : list[random(list.length)];
    /** False for what nobody asked for, if it would make the item something that a wanted one doesn't go on. */
    const sparesWanted = (one: ItemDef, id: string, affix: AffixDef) =>
        !affix.alters ||
        wanted.includes(id) ||
        wanted.every((other) => {
            const def = content.affixes?.[other];
            return !def || !canRollOn(def, one) || canRollOn(def, alterDef(one, affix));
        });
    const listCandidates = (one: ItemDef) =>
        listRollable(content, one).filter(
            ([id, affix]) =>
                getRollRange(affix, level) !== undefined && sparesWanted(one, id, affix),
        );
    let candidates = listCandidates(def);
    const familiesOf = (kind: AffixKind, only: (affix: AffixDef) => boolean = () => true) => [
        ...new Set(
            candidates
                .filter(([, affix]) => affix.kind === kind && only(affix))
                .map(([, affix]) => affix.family),
        ),
    ];
    const listGuaranteed = () => familiesOf('prefix', (affix) => affix.guaranteed === true);
    const { least, most, ofEach } = RARITIES[rarity];
    const [mostPrefixes, mostSuffixes] = [
        Math.min(ofEach, familiesOf('prefix').length),
        Math.min(ofEach, familiesOf('suffix').length),
    ];
    const asked = affixCount ?? least + random(most - least + 1);
    const count = Math.min(mostPrefixes + mostSuffixes, Math.max(asked, inherent.length));
    const fewestPrefixes = Math.max(
        count - mostSuffixes,
        listGuaranteed().length > 0 && count > 0 ? 1 : 0,
    );
    const rolledPrefixes =
        fewestPrefixes + random(Math.min(mostPrefixes, count) - fewestPrefixes + 1);
    const wantedOf = (kind: AffixKind) =>
        wanted.filter((id) => content.affixes?.[id]?.kind === kind).length;
    // Room for those that are wanted, as far as there is any.
    const prefixCount = Math.max(
        Math.min(wantedOf('prefix'), mostPrefixes, count),
        Math.min(rolledPrefixes, count - Math.min(wantedOf('suffix'), mostSuffixes, count)),
    );

    /** Those that alter the item, and so stay while the others roll again. */
    const kept: Rolled[] = [];
    let rolls: Rolled[] = [];
    const used = new Set<string>();
    const countOf = (kind: AffixKind) => rolls.filter(({ affix }) => affix.kind === kind).length;
    const add = (id: string, affix: AffixDef) => {
        rolls.push({ affix, rolled: { id, value: rollValue(affix, level, rng, tierOdds) } });
    };
    const rollOne = (kind: AffixKind, families: readonly string[]) => {
        const family = pick(families.filter((one) => !used.has(one)));
        if (family === undefined) return;
        used.add(family);
        const members = candidates.filter(
            ([, affix]) => affix.kind === kind && affix.family === family,
        );
        const [id, affix] = pick(members) ?? [];
        if (id !== undefined && affix) add(id, affix);
    };
    /** Adds those of a kind that are wanted, up to so many, and returns how many. */
    const addWanted = (kind: AffixKind, most: number): number => {
        const before = rolls.length;
        for (const id of wanted) {
            const [, affix] = candidates.find(([other]) => other === id) ?? [];
            if (affix?.kind !== kind || used.has(affix.family)) continue;
            if (rolls.length - before >= most) break;
            used.add(affix.family);
            add(id, affix);
        }
        return rolls.length - before;
    };
    const rollKind = (kind: AffixKind, target: number) => {
        const [families, guaranteed] = [
            familiesOf(kind),
            kind === 'prefix' ? listGuaranteed() : [],
        ];
        const had = countOf(kind);
        for (let index = had + addWanted(kind, target - had); index < target; index++) {
            const isMissing = guaranteed.length > 0 && !guaranteed.some((one) => used.has(one));
            rollOne(kind, isMissing ? guaranteed : families);
        }
    };
    const rollRest = () => {
        rollKind('prefix', prefixCount);
        rollKind('suffix', count - prefixCount);
    };
    rollRest();
    /** Families in which something alters the item. Whether it gets one is decided once each is on offer. */
    const decided = new Set<string>();
    let altered = def;
    for (;;) {
        const deciding = new Set(
            candidates.filter(([, { alters }]) => alters).map(([, { family }]) => family),
        );
        const fresh = rolls.filter(
            (one) =>
                !kept.includes(one) &&
                deciding.has(one.affix.family) &&
                canRollOn(one.affix, altered),
        );
        if (!fresh.some(({ affix }) => affix.alters)) break;
        for (const one of fresh) {
            // The one before it may have made the item something that this doesn't go on.
            if (!canRollOn(one.affix, altered)) continue;
            kept.push(one);
            altered = alterDef(altered, one.affix);
        }
        for (const family of deciding) decided.add(family);
        rolls = [...kept];
        used.clear();
        for (const { affix } of kept) used.add(affix.family);
        candidates = listCandidates(altered).filter(([, { family }]) => !decided.has(family));
        rollRest();
        // What the item is now may have too few of a kind, or some where it had too few.
        for (const kind of ['prefix', 'suffix'] as const)
            rollKind(kind, Math.min(ofEach, countOf(kind) + asked - rolls.length));
    }
    if (kept.length > 0)
        rolls.sort((a, b) => Number(a.affix.kind === 'suffix') - Number(b.affix.kind === 'suffix'));
    const affixes = rolls.map(({ rolled }) => rolled);

    return withRareName(content, rng, { kind, level, ...(affixes.length > 0 && { affixes }) });
}

/** The same item with a name of its own, if it is a rare or better that lacks one. Uniques keep theirs. */
export function withRareName<T extends Omit<Item, 'id'>>(content: Content, rng: Rng, item: T): T {
    const def = getItemDef(content, item.kind);
    const names = content.rareNames;
    const second =
        names &&
        wornOnOf(def)
            .map((slot) => names.second[slot])
            .find(Boolean);
    const isNamed = getRarity(item) !== 'common' && getRarity(item) !== 'magic';
    if (!isNamed || item.name !== undefined || isUnique(def) || !names || !second) return item;
    const pick = (list: readonly string[]) =>
        list[Math.min(list.length - 1, Math.floor(getNextFloat(rng) * list.length))] ?? '';
    return { ...item, name: `${pick(names.first)} ${pick(second)}`.trim() };
}

/** No condition waits longer than this, so the facts about the wearer stop counting here. */
export const LONGEST_FACT = 10 * TICK_RATE;

type Facts = Partial<Pick<Actor, 'pace' | 'health' | 'inGroup' | 'inventory' | 'sinceDodge'>>;

/** The stats that stretch what words stand for, see `Content.words`. */
type Stretches = Pick<Stats, 'lowHealthMargin' | 'fullHealthMargin' | 'stationaryLonger'>;

/** Absorbs floating point error. */
const TINY = 1e-9;

/** Whether someone counts as being on low or on full health, or on neither. */
export function describeHealth(
    { words }: Pick<Content, 'words'>,
    { health }: Partial<Pick<Actor, 'health'>>,
    maxHealth: number,
    { lowHealthMargin, fullHealthMargin }: Omit<Stretches, 'stationaryLonger'>,
): { isOnLowHealth: boolean; isOnFullHealth: boolean } {
    const share = maxHealth > 0 ? (health ?? maxHealth) / maxHealth : 1;
    return {
        isOnLowHealth: words !== undefined && share < words.lowHealth + lowHealthMargin - TINY,
        isOnFullHealth: share >= 1 - fullHealthMargin - TINY,
    };
}

/** The wearer's state, from the facts that the simulation keeps about it. */
export function getWearerState(
    content: Pick<Content, 'words' | 'items'>,
    actor: Facts,
    maxHealth: number,
    worn: WornState,
    stretches: Stretches,
): WearerState {
    const { still = 0, moved = 0, sinceRest = LONGEST_FACT } = actor.pace ?? {};
    const { isOnLowHealth, isOnFullHealth } = describeHealth(content, actor, maxHealth, stretches);
    return {
        isOnLowHealth,
        isOnFullHealth,
        isStationary: sinceRest / TICK_RATE <= stretches.stationaryLonger,
        isMoving: moved > 0 && still === 0,
        sinceDodge: (actor.sinceDodge ?? Infinity) / TICK_RATE,
        isInGroup: actor.inGroup === true,
        bagFilled: getBagFilled(content, actor.inventory),
        ...worn,
    };
}

/**
 * Keeps the facts about how an actor moves up to date, for one of its turns. Clients do the same
 * for their own player, so both agree.
 */
export function updatePace(
    { words }: Pick<Content, 'words'>,
    actor: Actor,
    hasMoved: boolean,
): void {
    const { still = 0, moved = 0, sinceRest = LONGEST_FACT } = actor.pace ?? {};
    const next = hasMoved
        ? { still: 0, moved: still > 0 ? 1 : Math.min(LONGEST_FACT, moved + 1) }
        : { still: Math.min(LONGEST_FACT, still + 1), moved };
    const isResting = words !== undefined && next.still >= words.stationary * TICK_RATE;
    actor.pace = { ...next, sinceRest: isResting ? 0 : Math.min(LONGEST_FACT, sinceRest + 1) };
    if (actor.sinceDodge === undefined) return;
    if (actor.sinceDodge >= LONGEST_FACT) delete actor.sinceDodge;
    else actor.sinceDodge++;
}

/**
 * The target of a hit as the stats of affixes go by it. A damage type's status counts once,
 * whichever of its buffs the target has.
 */
export function getTargetState(content: Content, target: Pick<Actor, 'buffs'>): TargetState {
    const statuses = DAMAGE_TYPES.filter((type: DamageType) => {
        const def = content.damageTypes?.[type];
        const buffs = [def?.ailment, ...(def?.statuses ?? [])];
        return buffs.some((buff) => buff !== undefined && (target.buffs[buff]?.stacks ?? 0) > 0);
    }).length;
    return { statuses, has: (buff) => (target.buffs[buff]?.stacks ?? 0) > 0 };
}

/** What an affix on an item remembers now, or what it starts from. */
export const readAffixState = (
    def: Pick<AffixEffects, 'state'>,
    item: Item,
    id: string,
): AffixState => item.state?.affixes[id] ?? def.state ?? {};

/**
 * Lets an affix's reaction change what it remembers, in place on the item, and counts a new version
 * if it changed. Reactions that it sets off, of the same affix too, read and change the same.
 */
export function changeAffixState(
    def: Pick<AffixEffects, 'state'>,
    item: Item,
    id: string,
    change: (state: AffixState) => void,
): void {
    if (!def.state) {
        change({});
        return;
    }
    const before = item.state;
    let live = before?.affixes[id];
    if (!live) {
        live = JSON.parse(JSON.stringify(def.state)) as AffixState;
        item.state = { version: before?.version ?? 0, affixes: { ...before?.affixes, [id]: live } };
    }
    const added = live === before?.affixes[id] ? undefined : item.state;
    const was = JSON.stringify(live);
    change(live);
    const state = item.state as ItemState;
    if (JSON.stringify(live) !== was) item.state = { ...state, version: state.version + 1 };
    // What starts as it would anyway is only kept once something changed.
    else if (added && state === added) {
        if (before) item.state = before;
        else delete item.state;
    }
}

/** Forgets what its affixes remember only while they do something, but for those that still do. */
export function forgetTransientState(
    content: Content,
    item: Item,
    active: readonly string[] = [],
): void {
    const affixes = item.state?.affixes;
    if (!affixes) return;
    const kept = Object.entries(affixes).filter(
        ([id]) => !isTransient(content, id) || active.includes(id),
    );
    if (kept.length === Object.keys(affixes).length) return;
    item.state = { version: (item.state?.version ?? 0) + 1, affixes: Object.fromEntries(kept) };
}

/**
 * Forgets what is remembered only while worn, everywhere in a world, and how well anyone keeps their
 * composure. A world that is loaded starts its fights over. Buffs that are gone from the game go too.
 */
export function forgetTransientStates(
    content: Content,
    world: Pick<World, 'actors' | 'drops' | 'accounts'>,
) {
    const inTown = Object.values(world.accounts ?? {}).flatMap(({ locker, shelves, clothes }) => [
        ...[...locker, ...Object.values(shelves).flat()].map(({ item }) => item),
        ...Object.values(clothes).flat(),
    ]);
    for (const item of [...world.drops.map((drop) => drop.item), ...inTown])
        forgetTransientState(content, item);
    for (const actor of world.actors) {
        delete actor.composure;
        actor.buffs = Object.fromEntries(
            Object.entries(actor.buffs).filter(([buff]) => content.buffs?.[buff]),
        );
        const { inventory } = actor;
        if (!inventory) continue;
        const { bag, worn, held } = inventory;
        for (const item of [...bag.map((placed) => placed.item), ...Object.values(worn), held])
            if (item) forgetTransientState(content, item);
    }
}
