import type { BuffName, SkillName } from './names.ts';
import type { TargetState } from './affixes.ts';
import type { Fan, SkillArea } from './area.ts';
import { growArea } from './area.ts';
import {
    describeHealth,
    findWornEffect,
    getAlteredDef,
    getWearerState,
    readAffixState,
} from './affixes.ts';
import type { ActorDef, Content } from './content.ts';
import { getActorDef, getBuffDef, getSkillDef } from './content.ts';
import type { Item, ItemDef } from './items.ts';
import { getItemDef } from './items.ts';
import type { Inventory } from './inventory.ts';
import { getWornItems } from './inventory.ts';
import { getLevel } from './levels.ts';
import { getPressedAs, getVariations } from './skillVariations.ts';
import type { Points, PointStat } from './statPoints.ts';
import { getPointShare } from './statPoints.ts';
import type { Theme } from './theme.ts';
import type { WeaponDef } from './weapons.ts';
import { pickWeapons } from './weapons.ts';
import type { Actor, ActorIdentity } from './world.ts';
import type { WeaponTurn } from './weaponTurns.ts';
import type { Wielder, WornAffix } from './wornAffixes.ts';
import { getWornState, isWorking, listWornAffixes } from './wornAffixes.ts';

// The numbers that classes, items and buffs add up, and what they come to.

/** What hurts whoever it hits, and what they can resist. */
export const HARMFUL_TYPES = [
    'physical',
    'kinetic',
    'fire',
    'cold',
    'static',
    'nature',
    'force',
    'spirit',
    'astral',
] as const;

/** What does nothing to enemies and heals allies instead, see `DamageTypeDef.heals`. */
export const HEALING_TYPES = ['life'] as const;

export const DAMAGE_TYPES = [...HARMFUL_TYPES, ...HEALING_TYPES] as const;

export type HarmfulType = (typeof HARMFUL_TYPES)[number];
export type HealingType = (typeof HEALING_TYPES)[number];
export type DamageType = HarmfulType | HealingType;

/** The types that come after this one in `DAMAGE_TYPES`. */
type TypesAfter<Type, All = typeof DAMAGE_TYPES> = All extends readonly [infer First, ...infer Rest]
    ? First extends Type
        ? Rest[number] & DamageType
        : TypesAfter<Type, Rest>
    : never;

/**
 * What something made of two types has the shape of. It has the colours of the other, unless it has its own. If one of them is what it
 * `leaves`, it strikes in its shape, and that breaks out where it struck, in its own colours.
 */
export type PairLook<Type extends DamageType = DamageType> =
    Type | { shape: Type; theme: Theme; leaves?: Type };

/** What each pair of types looks like together, once for each. */
export type PairShapes = {
    readonly [One in Exclude<DamageType, 'life'>]: {
        readonly [Other in TypesAfter<One>]: PairLook<One | Other>;
    };
};

export const isHealingType = (type: DamageType): type is HealingType =>
    (HEALING_TYPES as readonly DamageType[]).includes(type);

/** How much of each type something deals. As weights, which are shared out. */
export type DamageMix = Readonly<Partial<Record<DamageType, number>>>;

/** What the values of skills grow with: attack damage, which the weapon adds to, spell power, or thorns. */
export type Power = 'attack' | 'spell' | 'thorns';

/** A share of a power that a value of a skill grows by. */
export interface Growth {
    power: Power;
    share: number;
}

/** The same as a skill can say it: `weapon` leaves it to the weapon its user holds, see `getScales`. */
export type SkillPower = Power | 'weapon';

/** Armor works against these. */
export const WEAPON_TYPES: readonly HarmfulType[] = ['physical', 'kinetic'];

export type ResistanceStat = `${HarmfulType}Resistance`;
export type IncreaseStat = `${DamageType}Increased`;
export type BuildUpStat = `${DamageType}BuildUp`;
export type StatusStat = `${HarmfulType}Status`;

/** Everything that adds up. Shares are fractions: 0.1 is 10%. */
export type StatName =
    /** Flat, added to whatever the weapon rolls. */
    | 'attackDamage'
    /** Flat. Spells deal a share of it. */
    | 'spellPower'
    /** In points, for more damage of every kind, which adds up with other increases, see `getIncrease`. */
    | 'might'
    /** A share more damage, after increases, which multiplies with other sources of it. */
    | 'moreDamage'
    | IncreaseStat
    /** The chance of a critical hit that someone has by nature, the same at every level. */
    | 'criticalChance'
    /** The extra damage of a critical hit by nature: 0.5 is half as much again. */
    | 'criticalDamage'
    /** In points, for a higher chance of critical hits, see `getCriticalChance`. */
    | 'precision'
    /** In points, for more damage of critical hits, see `getCriticalDamage`. */
    | 'ferocity'
    /** In points, to use skills faster, see `getSkillSpeed`. */
    | 'haste'
    /** A share faster to attack with weapons, which other skills don't get. */
    | 'weaponSpeed'
    /** In points, for cooldowns to recover faster, see `getCooldownRate`. */
    | 'tempo'
    /** A share more ground that everything their skills do around a spot covers, see `getWidening`. */
    | 'areaOfEffect'
    /** A share faster to walk: 0.1 is 10% faster. */
    | 'movementSpeed'
    /** The share of what skills slow their user down by that is gone: at 0.1, half speed becomes 55%. */
    | 'castSlowReduced'
    /** A share faster for the dodge's cooldown to recover, on top of tempo. */
    | 'dodgeRecovery'
    /** A share closer that sleeping monsters let it come before they wake. */
    | 'stealth'
    /** A share more of the status that its hits of a type build up, such as burning for fire. */
    | BuildUpStat
    /** A share more that the status of a type does: the harm that it brings, or how long it takes away control. */
    | StatusStat
    /** The share of a buildup beyond what it takes that stays for the next time, see `buildUpTo`. */
    | 'buildUpKept'
    /** A share more that what a type's status strikes takes, and that everyone near it does, see `AilmentContext.strike`. */
    | 'strikeOnTarget'
    | 'strikeNearby'
    // These stretch what words stand for, see `Content.words`.
    /** Seconds longer that what happened counts as recent. */
    | 'recentlyLonger'
    /** Seconds that it still counts as stationary once it moves. */
    | 'stationaryLonger'
    /** The share of health that may be missing from full health. The best of several counts. */
    | 'fullHealthMargin'
    /** The share of maximum health by which low health begins earlier. The best of several counts. */
    | 'lowHealthMargin'
    /** Added to maximum health. */
    | 'health'
    /** Against physical and kinetic hits, better against small ones. */
    | 'armor'
    /** What each evasion charge takes off a hit. Nobody has charges without any, see `defences.ts`. */
    | 'evasion'
    /** How many evasion charges someone has beyond the usual ones. */
    | 'evasionCharges'
    /** A share faster for evasion charges to come back. */
    | 'evasionRecovery'
    /** Hits smaller than this use no evasion charge. */
    | 'evasionThreshold'
    /** Where a second bar over health settles, which is generated all the time and fades, see `defences.ts`. */
    | 'barrier'
    /** A share higher that the barrier settles, as it fades more slowly by as much. */
    | 'barrierRetention'
    /** The share of the damage it deals that comes back as health, see `createVampirism`. */
    | 'vampirism'
    /** In points, to restore more health to anyone, see `countHealing`. */
    | 'healingPower'
    /** Flat. What whoever hits their owner in melee takes, see `thorns.ts`. */
    | 'thorns'
    /** Health per second. */
    | 'naturalHealthRecovery'
    /** Added to how much one can have of what their class spends, see `VesselDef`. */
    | 'resourceLimit'
    /** More of it every second. */
    | 'resourceRecovery'
    /** A share more damage that each point of resistance holds. */
    | 'fortitude'
    /** A share faster for resistances to refill. */
    | 'naturalResistanceRecovery'
    /** In points, where 100 takes away all of a hit. Wears down as it does, see `defences.ts`. */
    | ResistanceStat;

export type StatLine = Readonly<Partial<Record<StatName, number>>>;

/** What someone's stats add up to. Those in points have to be turned into shares, see `statPoints.ts`. */
export type Stats = Readonly<
    Record<Exclude<StatName, PointStat>, number> & Record<PointStat, Points>
>;

type TypeStat = ResistanceStat | IncreaseStat | BuildUpStat | StatusStat;

/** Each by its name, so that a stat can't be missing here. */
const ZERO_OF_ITS_OWN: Readonly<Record<Exclude<StatName, TypeStat>, 0>> = {
    attackDamage: 0,
    spellPower: 0,
    might: 0,
    moreDamage: 0,
    criticalChance: 0,
    criticalDamage: 0,
    precision: 0,
    ferocity: 0,
    haste: 0,
    weaponSpeed: 0,
    tempo: 0,
    areaOfEffect: 0,
    movementSpeed: 0,
    castSlowReduced: 0,
    dodgeRecovery: 0,
    stealth: 0,
    buildUpKept: 0,
    strikeOnTarget: 0,
    strikeNearby: 0,
    recentlyLonger: 0,
    stationaryLonger: 0,
    fullHealthMargin: 0,
    lowHealthMargin: 0,
    health: 0,
    armor: 0,
    evasion: 0,
    evasionCharges: 0,
    evasionRecovery: 0,
    evasionThreshold: 0,
    barrier: 0,
    barrierRetention: 0,
    vampirism: 0,
    healingPower: 0,
    thorns: 0,
    naturalHealthRecovery: 0,
    resourceLimit: 0,
    resourceRecovery: 0,
    fortitude: 0,
    naturalResistanceRecovery: 0,
};

const zeroOfType = (type: DamageType) => ({ [`${type}Increased`]: 0, [`${type}BuildUp`]: 0 });

const ZERO = Object.assign(
    {},
    ZERO_OF_ITS_OWN,
    ...DAMAGE_TYPES.map(zeroOfType),
    ...HARMFUL_TYPES.map((type) => ({ [`${type}Resistance`]: 0, [`${type}Status`]: 0 })),
) as Readonly<Record<StatName, number>>;

/** Stats that are counted as they are, rather than as shares. Resistances are in points too. */
export const FLAT_STATS: ReadonlySet<StatName> = new Set([
    'attackDamage',
    'spellPower',
    'health',
    'armor',
    'evasion',
    'evasionCharges',
    'evasionThreshold',
    'barrier',
    'naturalHealthRecovery',
    'resourceLimit',
    'resourceRecovery',
    'might',
    'precision',
    'ferocity',
    'haste',
    'tempo',
    'healingPower',
    'thorns',
    'recentlyLonger',
    'stationaryLonger',
]);

/** Stats that multiply across sources instead of adding up: 20% more and 20% more are 44% more. */
export const MORE_STATS: ReadonlySet<StatName> = new Set(['moreDamage']);

/** Stats of which only the best source counts. */
const BEST_STATS: ReadonlySet<StatName> = new Set(['fullHealthMargin', 'lowHealthMargin']);

export const resistanceOf = (type: HarmfulType): ResistanceStat => `${type}Resistance`;

type Wearer = ActorIdentity &
    Pick<Actor, 'buffs'> &
    Partial<Pick<Actor, 'inventory' | 'health' | 'pace' | 'inGroup' | 'fromMount' | 'experience'>>;

/** Each item it wears once, also those that fill several slots. */
const getWorn = (actor: Partial<Pick<Actor, 'inventory'>>): Item[] =>
    actor.inventory ? getWornItems(actor.inventory) : [];

/** Stats to add more to, all of them as plain numbers. */
const copyStats = (stats: Stats) => ({ ...stats }) as unknown as Record<string, number>;

/** Adds a stat line to a sum, `times` over. Those in `MORE_STATS` multiply, and of others the best counts. */
function addStats(sum: Record<string, number>, line: StatLine | undefined, times = 1): void {
    for (const [name, value] of Object.entries(line ?? {})) {
        if (MORE_STATS.has(name as StatName))
            sum[name] = (1 + sum[name]!) * (1 + value) ** times - 1;
        else if (BEST_STATS.has(name as StatName)) sum[name] = Math.max(sum[name]!, value);
        else sum[name]! += value * times;
    }
}

/** The affixes whose stats don't change while it wears the same, by the list that they are from. */
const steadyCache = new WeakMap<readonly WornAffix[], WornAffix[]>();
/** Those whose stats go by what holds now or by what they remember, which `getStats` asks every time. */
const liveCache = new WeakMap<readonly WornAffix[], WornAffix[]>();

function keepIn(
    cache: WeakMap<readonly WornAffix[], WornAffix[]>,
    affixes: readonly WornAffix[],
    counts: (affix: WornAffix) => boolean,
): WornAffix[] {
    const known = cache.get(affixes) ?? affixes.filter(counts);
    cache.set(affixes, known);
    return known;
}

const getSteadyAffixes = (affixes: readonly WornAffix[]) =>
    keepIn(steadyCache, affixes, ({ def }) => def.stats !== undefined && !def.state);

const getLiveAffixes = (affixes: readonly WornAffix[]) =>
    keepIn(liveCache, affixes, ({ def }) => !!def.when || (def.stats !== undefined && !!def.state));

const NOTHING_WORN: Inventory['worn'] = {};
type ByDef = Map<ActorDef, Stats>;
/** Buffs and inventories are replaced, never changed, so the same ones add up to the same. */
const cache = new WeakMap<Content, WeakMap<object, WeakMap<object, ByDef>>>();
/** What the live affixes come to on top, by which of them hold and what they remember. */
const liveSums = new WeakMap<Stats, Map<string, Stats>>();
/** The same with what a mount gives on top. */
const mountedSums = new WeakMap<Stats, Map<string, Stats>>();
/** Old versions of what affixes remember never come back, so only the latest few are kept. */
const LIVE_SUMS_KEPT = 16;

/** The same without any buffs, as those change all the time and most of them give no stats. */
const bareCache = new WeakMap<Content, WeakMap<object, ByDef>>();

/** What the class, the items it wears and their affixes that always hold add up to. */
function getBareStats(
    content: Content,
    actor: Wielder,
    worn: Inventory['worn'],
    def: ActorDef,
): Stats {
    const byWorn = bareCache.get(content) ?? new WeakMap<object, ByDef>();
    bareCache.set(content, byWorn);
    const byDef = byWorn.get(worn) ?? new Map<ActorDef, Stats>();
    byWorn.set(worn, byDef);
    const known = byDef.get(def);
    if (known) return known;

    const sum: Record<string, number> = { ...ZERO };
    addStats(sum, def.stats);
    for (const item of getWorn(actor)) addStats(sum, getItemDef(content, item.kind).stats);
    for (const { def: affix, value, power } of getSteadyAffixes(listWornAffixes(content, actor)))
        addStats(sum, affix.stats?.(value, {}, power));
    const stats = sum as unknown as Stats;
    byDef.set(def, stats);
    return stats;
}

/**
 * What the class, the items it wears and their affixes that always hold add up to, whatever else is true of it now, and
 * these lines on top, such as those of conditions that its gear alone decides. Without buffs, and as plain numbers.
 */
export function getGearStats(
    content: Content,
    actor: Wielder,
    more: readonly StatLine[],
): Readonly<Record<StatName, number>> {
    const worn = actor.inventory?.worn ?? NOTHING_WORN;
    const sum = copyStats(getBareStats(content, actor, worn, getActorDef(content, actor)));
    for (const line of more) addStats(sum, line);
    return sum as Record<StatName, number>;
}

/** Several lines in one, which add up as they do in everyone's stats. */
export function sumStatLines(lines: readonly StatLine[]): StatLine {
    const sum: Record<string, number> = { ...ZERO };
    for (const line of lines) addStats(sum, line);
    return Object.fromEntries(Object.entries(sum).filter(([, value]) => value !== 0));
}

function hasBuffStats(content: Content, { buffs }: Pick<Actor, 'buffs'>): boolean {
    for (const name in buffs) if (getBuffDef(content, name).stats) return true;
    return false;
}

/** What the class, the items it wears, their affixes that always hold and its buffs add up to. */
function getSteadyStats(content: Content, actor: Wearer): Stats {
    const worn = actor.inventory?.worn ?? NOTHING_WORN;
    const def = getActorDef(content, actor);
    const bare = getBareStats(content, actor, worn, def);
    // Buffs are other objects every tick, so nothing is kept by them unless it has to be.
    if (!hasBuffStats(content, actor)) return bare;
    const byBuffs = cache.get(content) ?? new WeakMap<object, WeakMap<object, ByDef>>();
    cache.set(content, byBuffs);
    const byWorn = byBuffs.get(actor.buffs) ?? new WeakMap<object, ByDef>();
    byBuffs.set(actor.buffs, byWorn);
    const byDef = byWorn.get(worn) ?? new Map<ActorDef, Stats>();
    byWorn.set(worn, byDef);
    const known = byDef.get(def);
    if (known) return known;

    const sum = copyStats(bare);
    for (const [name, { stacks }] of Object.entries(actor.buffs))
        addStats(sum, getBuffDef(content, name).stats, stacks);
    const stats = sum as unknown as Stats;
    byDef.set(def, stats);
    return stats;
}

/** The health of its body alone, without items and buffs, which grows with its level, see `LevelTable.health`. */
export function getBodyHealth(content: Content, actor: Wearer, level?: number): number {
    const { maxHealth } = getActorDef(content, actor);
    const grow = content.levels?.health;
    return grow ? maxHealth * grow(level ?? getLevel(content, actor)) : maxHealth;
}

/**
 * Its maximum health, from the health stat in these stats. `getMaxHealth` gives it from all of
 * them; conditions go by it before they add their own, which they could otherwise depend on.
 */
export function getMaxHealthFrom(content: Content, actor: Wearer, stats: Stats): number {
    let maxHealth = getBodyHealth(content, actor) + stats.health;
    let factor = 1;
    for (const name in actor.buffs) {
        const def = getBuffDef(content, name);
        maxHealth += (def.healthAdded ?? 0) * (actor.buffs[name]?.stacks ?? 1);
        if (def.healthFactor !== undefined)
            factor *= def.healthFactor ** (actor.buffs[name]?.stacks ?? 1);
    }
    return maxHealth * factor;
}

/**
 * Everything that gives one of `MORE_STATS` right now, each of which multiplies on its own, by the
 * affix or buff that gives it. Together they come to what `getStats` says.
 */
export function listSources(
    content: Content,
    actor: Wearer,
    stat: StatName,
): { name: string; value: number }[] {
    const sources: { name: string; value: number }[] = [];
    const add = (name: string, line: StatLine | undefined, times = 1) => {
        const value = line?.[stat];
        if (value) for (let i = 0; i < times; i++) sources.push({ name, value });
    };
    const def = getActorDef(content, actor);
    add(def.name ?? actor.kind, def.stats);
    for (const item of getWorn(actor)) {
        const itemDef = getItemDef(content, item.kind);
        add(itemDef.name, itemDef.stats);
        for (const { item: on, id, def: affix, value, power } of listWornAffixes(content, actor)) {
            if (on !== item) continue;
            const state = readAffixState(affix, item, id);
            add(affix.name, affix.stats?.(value, state, power));
            if (affix.when && isHolding(content, actor, item, id))
                add(affix.name, affix.when.stats(value, state));
        }
    }
    for (const [name, { stacks }] of Object.entries(actor.buffs)) {
        const buff = getBuffDef(content, name);
        add(buff.name ?? name, buff.stats, stacks);
    }
    add('Your mount', actor.fromMount);
    return sources;
}

/** Whether an affix does anything for its wearer now, and its condition holds, as `getStats` asks it. */
export function isHolding(content: Content, actor: Wearer, item: Item, id: string): boolean {
    const def = findWornEffect(content, id);
    const worn = getWornState(content, actor);
    if (def && !isWorking(content, actor, item, def)) return false;
    if (!def?.when) return true;
    const steady = getSteadyStats(content, actor);
    const maxHealth = getMaxHealthFrom(content, actor, steady);
    const wearer = getWearerState(content, actor, maxHealth, worn, steady);
    return def.when.holds(wearer, readAffixState(def, item, id));
}

/**
 * Everything that the class, the items it wears, their affixes and its buffs add up to. Nothing
 * accumulates: conditional affixes are asked whether they hold every time, and what they come to is
 * kept only for as long as the same ones hold and remember the same.
 */
export function getStats(content: Content, actor: Wearer): Stats {
    const own = getOwnStats(content, actor);
    const { fromMount } = actor;
    if (!fromMount) return own;
    const key = JSON.stringify(fromMount);
    const sums = mountedSums.get(own) ?? new Map<string, Stats>();
    mountedSums.set(own, sums);
    const known = sums.get(key);
    if (known) return known;
    const sum = copyStats(own);
    addStats(sum, fromMount);
    if (sums.size >= LIVE_SUMS_KEPT) sums.clear();
    const stats = sum as unknown as Stats;
    sums.set(key, stats);
    return stats;
}

/** The same without what their mount gives, see `Actor.fromMount`. */
function getOwnStats(content: Content, actor: Wearer): Stats {
    const steady = getSteadyStats(content, actor);
    const live = getLiveAffixes(listWornAffixes(content, actor));
    if (live.length === 0) return steady;
    const wearer = getWearerState(
        content,
        actor,
        getMaxHealthFrom(content, actor, steady),
        getWornState(content, actor),
        steady,
    );
    let key = '';
    const holding = live.map(({ item, id, def }) => {
        const state = readAffixState(def, item, id);
        const holds = def.when?.holds(wearer, state) ?? true;
        key += `${holds ? 1 : 0}.${def.state ? (item.state?.version ?? 0) : ''},`;
        return holds && state;
    });
    const sums = liveSums.get(steady) ?? new Map<string, Stats>();
    liveSums.set(steady, sums);
    const known = sums.get(key);
    if (known) return known;
    const sum = copyStats(steady);
    live.forEach(({ item, id, def, value, power }, index) => {
        if (def.state) addStats(sum, def.stats?.(value, readAffixState(def, item, id), power));
        const state = holding[index];
        if (state && def.when) addStats(sum, def.when.stats(value, state));
    });
    if (sums.size >= LIVE_SUMS_KEPT) sums.clear();
    const stats = sum as unknown as Stats;
    sums.set(key, stats);
    return stats;
}

/**
 * Its stats for one hit, `seconds` after a dodge: these, and what its affixes add to such a hit, see
 * `AffixDef.afterDodge`. Nothing if none of them reach that far.
 */
export function getAfterDodgeStats(
    content: Content,
    actor: Wearer,
    stats: Stats,
    seconds: number,
): Stats | undefined {
    let sum: Record<string, number> | undefined;
    for (const { def, value } of listWornAffixes(content, actor)) {
        const { afterDodge } = def;
        if (!afterDodge || seconds > afterDodge.seconds) continue;
        sum ??= copyStats(stats);
        addStats(sum, afterDodge.stats(value));
    }
    return sum as unknown as Stats | undefined;
}

/** Whether someone is on low health, wherever that begins for them. */
export function isOnLowHealth(content: Content, actor: Actor): boolean {
    const stats = getStats(content, actor);
    return describeHealth(content, actor, getMaxHealthFrom(content, actor, stats), stats)
        .isOnLowHealth;
}

/**
 * Its stats for one hit on a target as it is now, or from them: these, and what its affixes add
 * against such an enemy, see `AffixDef.against`. Nothing if none of them do.
 */
export function getAgainstStats(
    content: Content,
    actor: Wearer,
    stats: Stats,
    target: () => TargetState,
): Stats | undefined {
    let sum: Record<string, number> | undefined;
    let state: TargetState | undefined;
    for (const { def, value } of listWornAffixes(content, actor)) {
        const { against } = def;
        if (!against) continue;
        state ??= target();
        if (!against.holds(state)) continue;
        sum ??= copyStats(stats);
        addStats(sum, against.stats(value));
    }
    return sum as unknown as Stats | undefined;
}

/** So much damage of each type. */
export type DamageAmounts = Readonly<Partial<Record<DamageType, number>>>;

/**
 * The damage that its buffs add to the next hit of its skills that lands, see `BuffDef.nextHitDamage`.
 * Nothing if no buff does. `spend` takes away the buffs that it counted.
 */
export function getNextHit(
    content: Content,
    actor: Pick<Actor, 'buffs'>,
    spend: (buff: BuffName) => void,
): DamageAmounts | undefined {
    const damage: Partial<Record<DamageType, number>> = {};
    let isSpent = false;
    for (const [name, { stacks }] of Object.entries(actor.buffs)) {
        const { nextHitDamage } = getBuffDef(content, name);
        if (!nextHitDamage) continue;
        addMix(damage, nextHitDamage, stacks);
        spend(name);
        isSpent = true;
    }
    return isSpent ? damage : undefined;
}

/** An item that is a weapon. */
export type WeaponItemDef = ItemDef & { weapon: WeaponDef };

/** Weapons that want the other hand empty, as they are while it isn't. Each stays one and the same definition. */
const pairedWeapons = new WeakMap<WeaponItemDef, WeaponItemDef>();

function getPaired(def: WeaponItemDef): WeaponItemDef {
    const { pairedShare, damage } = def.weapon;
    if (pairedShare === undefined) return def;
    const known = pairedWeapons.get(def);
    if (known) return known;
    const left = { min: damage.min * pairedShare, max: damage.max * pairedShare };
    const paired = { ...def, weapon: { ...def.weapon, damage: left } };
    pairedWeapons.set(def, paired);
    return paired;
}

type HeldWeapons = ReturnType<typeof findHeldWeapons>;
type HeldWeapon = HeldWeapons[number];
/** What was found for something worn, which never changes: whoever changes gear gets another object. */
const heldWeapons = new WeakMap<object, { content: Content; body: unknown; held: HeldWeapons }>();

/** The weapons it holds and in which slot, in the order of its body's slots: the main hand first. */
function getHeldWeapons(content: Content, actor: Wielder): Readonly<HeldWeapons> {
    const worn = actor.inventory?.worn;
    if (!worn) return [];
    const { body } = getActorDef(content, actor);
    const known = heldWeapons.get(worn);
    if (known?.content === content && known.body === body) return known.held;
    const held = findHeldWeapons(content, actor);
    heldWeapons.set(worn, { content, body, held });
    return held;
}

function findHeldWeapons(content: Content, actor: Wielder) {
    const slots = getActorDef(content, actor).body?.slots ?? [];
    const placeOf = (item: Item) =>
        slots.findIndex(({ name }) => actor.inventory?.worn[name]?.id === item.id);
    const { isSingleWielding } = getWornState(content, actor);
    return getWorn(actor)
        .map((item) => ({ item, def: getItemDef(content, item.kind), place: placeOf(item) }))
        .filter((one): one is { item: Item; def: WeaponItemDef; place: number } => !!one.def.weapon)
        .map((one) => (isSingleWielding ? one : { ...one, def: getPaired(one.def) }))
        .sort((a, b) => a.place - b.place)
        .map(({ item, def, place }) => ({
            ...{ item, def, weapon: def.weapon, slot: slots[place]?.name },
            ...(def.tags && { tags: def.tags }),
            ...(def.weakType && { weakType: def.weakType }),
            ...(def.fills !== undefined && { fills: def.fills }),
        }));
}

/** The weapons it holds, the main hand first. */
export const getWeapons = (content: Content, actor: Wielder): WeaponItemDef[] =>
    getHeldWeapons(content, actor).map(({ def }) => def);

/** A weapon as it is in someone's hands now, see `WeaponDef.pairedShare`. Undefined for what they don't hold. */
export const findWeaponInHand = (
    content: Content,
    actor: Wielder,
    { id }: Item,
): WeaponDef | undefined =>
    getHeldWeapons(content, actor).find(({ item }) => item.id === id)?.weapon;

/** The same as in `getWeaponsFor`, with the hands they are in. */
const getHeldFor = (content: Content, actor: Wielder, skill: SkillName | undefined) =>
    pickWeapons(content, getHeldWeapons(content, actor), content.skills[skill ?? '']?.needs);

/** The weapon whose turn it is with a skill, and the slot it is in. Undefined for bare hands. */
export function getHeldInTurn(
    content: Content,
    actor: Wielder,
    skill: SkillName,
    turn: number,
): Readonly<HeldWeapon> | undefined {
    const weapons = getHeldFor(content, actor, skill) ?? [];
    return weapons[turn % Math.max(1, weapons.length)];
}

/**
 * The weapons that one of its skills uses, see `pickWeapons`. Undefined if none it holds fits, so that
 * it can't use the skill.
 */
export const getWeaponsFor = (
    content: Content,
    actor: Wielder,
    skill: SkillName | undefined,
): readonly WeaponItemDef[] | undefined => getHeldFor(content, actor, skill)?.map(({ def }) => def);

/** All weapons that take turns as a skill is used again and again, also with variations for either. */
function listHeldInTurn(
    content: Content,
    actor: Wielder,
    skill: SkillName | undefined,
): readonly HeldWeapon[] {
    const own = getHeldFor(content, actor, skill) ?? [];
    if (skill === undefined || own.length === 0 || !content.skills[skill]) return own;
    const variations = getVariations(content, getPressedAs(content, skill));
    if (variations.length === 1 || !variations.every((one) => usesWeapons(content, one)))
        return own;
    const used = new Set(variations.flatMap((one) => getHeldFor(content, actor, one) ?? []));
    return getHeldWeapons(content, actor).filter((one) => used.has(one));
}

/** Whether a skill uses two weapons at the same moment, see `SkillDef.twoWeapons`, and its user holds two for it. */
export function usesBoth(content: Content, actor: Wielder, skill: SkillName): boolean {
    const { twoWeapons } = content.skills[skill] ?? {};
    if (twoWeapons !== 'double' && twoWeapons !== 'combined') return false;
    return listHeldInTurn(content, actor, skill).length > 1;
}

/** What one attack of a skill is made with. Undefined stands for bare hands. */
function listHeldAt(
    content: Content,
    actor: Wielder,
    skill: SkillName,
    turn: WeaponTurn,
): readonly [HeldWeapon | undefined, ...HeldWeapon[]] {
    if (turn !== 'both') return [getHeldInTurn(content, actor, skill, turn)];
    const [first, ...others] = listHeldInTurn(content, actor, skill);
    return [first, ...others];
}

/** The weapon that one attack of a skill is made with, or that of the main hand if it is made with both. */
export const getWeaponAt = (
    content: Content,
    actor: Wielder,
    skill: SkillName,
    turn: WeaponTurn,
): WeaponDef | undefined => listHeldAt(content, actor, skill, turn)[0]?.weapon;

/**
 * How fast it attacks, compared with bare hands: with all of its weapons, or those that a skill uses, and
 * with what adds to the speed of attacks. Several count as their average, unless the skill is as fast as the one
 * whose `turn` it is, see `SkillDef.twoWeapons`.
 */
export function getWeaponSpeed(
    content: Content,
    actor: Wearer,
    skill?: SkillName,
    turn = 0,
): number {
    const faster = Math.max(0.1, 1 + getStats(content, actor).weaponSpeed);
    const isInTurn = content.skills[skill ?? '']?.twoWeapons === 'inTurn';
    const inUse =
        skill !== undefined && isInTurn ? getHeldInTurn(content, actor, skill, turn) : undefined;
    const weapons: readonly HeldWeapon[] = inUse ? [inUse] : listHeldInTurn(content, actor, skill);
    if (weapons.length === 0) return faster;
    const mean = weapons.reduce((sum, { weapon }) => sum + (weapon.speed ?? 1), 0) / weapons.length;
    return faster * mean;
}

/** What an attack with this weapon deals, see `getAttackDamage`. */
function getDamageWith(
    content: Content,
    actor: Wearer,
    weapon: WeaponDef | undefined,
    roll: number,
): number {
    const { min, max } = weapon?.damage ?? { min: 0, max: 0 };
    return min + (max - min) * roll + getStats(content, actor).attackDamage;
}

/**
 * What an attack deals before anything multiplies it: what the weapon rolls, from 0 to 1, and the
 * flat attack damage on top. With two weapons, `turn` decides whose turn it is, see `Actor.swings`.
 * With a `skill`, only the weapons that it uses count.
 */
export const getAttackDamage = (
    content: Content,
    actor: Wearer,
    roll = 0.5,
    turn = 0,
    skill = '',
): number =>
    getDamageWith(content, actor, getHeldInTurn(content, actor, skill, turn)?.weapon, roll);

/** What a point of a power is worth next to a point of attack damage. */
export const getPowerWorth = ({ powerWorth = {} }: Content, power: Power): number =>
    powerWorth[power] ?? 1;

function getPowerWith(
    content: Content,
    actor: Wearer,
    power: Power,
    weapon: WeaponDef | undefined,
    roll: number,
): number {
    if (power === 'attack') return getDamageWith(content, actor, weapon, roll);
    const { spellPower, thorns } = getStats(content, actor);
    return power === 'spell' ? spellPower : thorns;
}

/** What a value of a skill comes to for each 1 of its share. The rest is as in `getAttackDamage`. */
export const getPower = (
    content: Content,
    actor: Wearer,
    power: Power,
    roll = 0.5,
    turn = 0,
    skill = '',
): number =>
    getPowerWith(content, actor, power, getHeldInTurn(content, actor, skill, turn)?.weapon, roll);

const getScalesWith = (
    content: Content,
    skill: SkillName,
    weapon: WeaponDef | undefined,
): Readonly<Record<string, Power>> => {
    const scales = Object.entries(content.skills[skill]?.scales ?? {}) as [string, SkillPower][];
    const ofWeapon = weapon?.power ?? 'attack';
    return Object.fromEntries(
        scales.map(([name, power]) => [name, power === 'weapon' ? ofWeapon : power]),
    );
};

/**
 * What each of the values that a skill `scales` grows with in its user's hands. `weapon` stands for the
 * power of the weapon whose turn it is, or attack damage for bare hands. `turn` is as in
 * `getAttackDamage`.
 */
export const getScales = (
    content: Content,
    actor: Wielder,
    skill: SkillName,
    turn = 0,
): Readonly<Record<string, Power>> =>
    getScalesWith(content, skill, getHeldInTurn(content, actor, skill, turn)?.weapon);

function getGrowthWith(
    content: Content,
    skill: SkillName,
    weapon: WeaponDef | undefined,
): Readonly<Record<string, readonly Growth[]>> {
    const { values = {}, adds = {}, scales = {} } = content.skills[skill] ?? {};
    const growth: Record<string, Growth[]> = {};
    for (const [name, power] of Object.entries(getScalesWith(content, skill, weapon))) {
        // One share stands for whichever power the weapon has, so it can't know how many points that comes in.
        const worth = scales[name] === 'weapon' ? getPowerWorth(content, power) : 1;
        growth[name] = [{ power, share: (values[name] ?? 0) * worth }];
    }
    for (const [name, shares] of Object.entries(adds))
        for (const [power, share] of Object.entries(shares ?? {}) as [Power, number][])
            (growth[name] ??= []).push({ power, share });
    return growth;
}

/** Everything that each value of a skill grows by in its user's hands: what it `scales` with, and `adds`. */
export const getGrowth = (
    content: Content,
    actor: Wielder,
    skill: SkillName,
    turn = 0,
): Readonly<Record<string, readonly Growth[]>> =>
    getGrowthWith(content, skill, getHeldInTurn(content, actor, skill, turn)?.weapon);

function scalesWith(content: Content, skill: SkillName, powers: readonly SkillPower[]): boolean {
    const { scales = {}, adds = {} } = content.skills[skill] ?? {};
    const isOne = (power: string | undefined) => powers.some((one) => one === power);
    return (
        Object.values(scales).some(isOne) ||
        Object.values(adds).some((shares) => Object.keys(shares ?? {}).some(isOne))
    );
}

/** Whether a skill goes by its user's weapons at all, and so is as fast and takes turns with them. */
export const usesWeapons = (content: Content, skill: SkillName): boolean =>
    scalesWith(content, skill, ['attack', 'weapon']);

/** How many times as wide as usual their circles are. The ground they cover grows with its square. */
export const getWidening = ({ areaOfEffect }: Pick<Stats, 'areaOfEffect'>): number =>
    Math.sqrt(getGround(areaOfEffect));

/** How many times as much ground as usual so much Area of Effect covers. */
const getGround = (areaOfEffect: number): number => Math.max(0, 1 + areaOfEffect);

const countStacks = ({ buffs }: Pick<Actor, 'buffs'>) => ({
    stacksOf: (buff: string) => buffs[buff]?.stacks ?? 0,
});

/** The Area of Effect that a skill has right now, also by `SkillDef.growsBy`. */
export function getAreaOfEffectNow(
    content: Content,
    actor: Actor,
    skill: SkillName,
    turn: WeaponTurn = 0,
): number {
    const { areaOfEffect } = getStats(content, actor);
    const def = getSkillDef(content, skill);
    if (!def.growsBy) return areaOfEffect;
    return (
        areaOfEffect +
        def.growsBy(getSkillValues(content, actor, skill, 0.5, turn), countStacks(actor))
    );
}

/** The area of a skill as large as it is right now. */
export function getAreaNow(
    content: Content,
    actor: Actor,
    skill: SkillName,
    turn: WeaponTurn = 0,
): SkillArea {
    const { area } = getSkillDef(content, skill);
    return growArea(area, getGround(getAreaOfEffectNow(content, actor, skill, turn)));
}

/** What a skill fires right now, if that is more than one shot, see `SkillDef.fanBy`. */
export const getFanNow = (
    content: Content,
    actor: Actor,
    skill: SkillName,
    turn: WeaponTurn = 0,
): Fan | undefined =>
    getSkillDef(content, skill).fanBy?.(
        getSkillValues(content, actor, skill, 0.5, turn),
        countStacks(actor),
        getWeaponAt(content, actor, skill, turn),
    );

const sumOf = (mix: DamageMix) => Object.values(mix).reduce((sum, share) => sum + share, 0);

/** Adds the shares of a mix to a sum, each times `part`. */
function addMix(sum: Partial<Record<DamageType, number>>, mix: DamageMix, part = 1): void {
    for (const [type, share] of Object.entries(mix) as [DamageType, number][])
        if (share > 0) sum[type] = (sum[type] ?? 0) + share * part;
}

/** Several mixes in one. */
export function sumMixes(mixes: readonly DamageMix[]): DamageMix {
    const sum: Partial<Record<DamageType, number>> = {};
    for (const mix of mixes) addMix(sum, mix);
    return sum;
}

/** What someone's damage is made of, by where it comes from. */
export interface Alignment {
    /** What items and affixes align them with. More than 1 in all if those add up to that. */
    own: DamageMix;
    /** What weapons, or one's nature, deal on their own. It gives way to other types, but not to its own. */
    weak: DamageMix;
}

/** What someone's damage is made of without any items, if a buff or their kind says so. */
export function getNaturalTypes(
    content: Content,
    wearer: ActorIdentity & Pick<Wearer, 'buffs'>,
): DamageMix | undefined {
    for (const name in wearer.buffs) {
        const { types } = getBuffDef(content, name);
        if (types) return types;
    }
    return getActorDef(content, wearer).types;
}

/**
 * How much is left of each weak type. `room` is how much of 100% they fill without anything else worn, by
 * their part of `types`, and `others` is what else aligns the wearer. Only its other types take room away,
 * so what is of a weak type adds to it and never replaces it.
 */
export function getWeakShares(types: DamageMix, room: number, others: DamageMix): DamageMix {
    const weak: Partial<Record<DamageType, number>> = {};
    const all = sumOf(types);
    for (const [type, part] of Object.entries(types) as [DamageType, number][])
        addMix(weak, { [type]: room - (sumOf(others) - (others[type] ?? 0)) }, part / all);
    return weak;
}

/** What someone deals with this weapon, or without any, see `listAlignments`. */
function getAlignmentWith(
    content: Content,
    actor: Wearer,
    held: HeldWeapon | undefined,
): Alignment {
    const inHands = new Set(getHeldWeapons(content, actor).map(({ item }) => item.id));
    /** Whether an item has a say in it, as those in the other hand don't. */
    const counts = ({ id }: Item) => id === held?.item.id || !inHands.has(id);
    const others: Partial<Record<DamageType, number>> = {};
    for (const item of getWorn(actor))
        if (!inHands.has(item.id)) addMix(others, getAlteredDef(content, item).types ?? {});
    for (const { item, def, value } of listWornAffixes(content, actor))
        if (counts(item)) addMix(others, def.types?.(value) ?? {});
    const { types: ofWeapon = {}, weakType } = held ? getAlteredDef(content, held.item) : {};
    const filling = weakType
        ? { [weakType]: 1 }
        : (getNaturalTypes(content, actor) ?? { physical: 1 });
    return {
        own: sumMixes([ofWeapon, others]),
        weak: getWeakShares(filling, 1 - sumOf(ofWeapon), others),
    };
}

/**
 * What aligns each hand that holds a weapon, the main hand first, or both together if they are bare. Items and
 * affixes align their wearer with types, see `ItemDef.types`: those of a weapon only the hand that it is in, and all
 * others both. The weak alignment of a weapon, or without one what its wearer's kind deals by nature, fills what that
 * weapon itself leaves of 100%, as far as other types don't take that, see `getWeakShares`.
 */
export function listAlignments(content: Content, actor: Wearer): Alignment[] {
    const held = getHeldWeapons(content, actor);
    return (held.length > 0 ? held : [undefined]).map((one) =>
        getAlignmentWith(content, actor, one),
    );
}

/** As shares that add up to 1. Above 100%, the types of an alignment share what there is. */
function toMix({ own, weak }: Alignment): DamageMix {
    const mix = { ...own };
    addMix(mix, weak);
    const total = sumOf(mix);
    return Object.fromEntries(Object.entries(mix).map(([type, share]) => [type, share / total]));
}

/** Several mixes in one, each with as much of a say as its weight. */
function blendMixes(parts: readonly { mix: DamageMix; weight: number }[]): DamageMix {
    const [first, ...others] = parts;
    if (first && others.length === 0) return first.mix;
    const total = parts.reduce((sum, { weight }) => sum + weight, 0);
    const sum: Partial<Record<DamageType, number>> = {};
    for (const { mix, weight } of parts)
        addMix(sum, mix, total > 0 ? weight / total : 1 / parts.length);
    return sum;
}

/** What it deals without a weapon is made of, as shares that add up to 1: the average of both hands. */
export const getDamageMix = (content: Content, actor: Wearer): DamageMix =>
    blendMixes(
        listAlignments(content, actor).map((alignment) => ({ mix: toMix(alignment), weight: 1 })),
    );

/** The type with the largest share. The first in `DAMAGE_TYPES` wins a tie. */
export function getMainType(mix: DamageMix): DamageType {
    let main: DamageType = 'physical';
    for (const type of DAMAGE_TYPES) if ((mix[type] ?? 0) > (mix[main] ?? 0)) main = type;
    return main;
}

/** A type with less of a mix than this doesn't show next to the main one. */
const LEAST_SHOWN = 0.2;

/** The two types that show, first the one with more. Undefined if only one does. */
export function getMainPair(mix: DamageMix): readonly [DamageType, DamageType] | undefined {
    const [first, second] = DAMAGE_TYPES.filter((type) => (mix[type] ?? 0) >= LEAST_SHOWN - 1e-9)
        // Those that come first in `DAMAGE_TYPES` win a tie.
        .toSorted((one, other) => (mix[other] ?? 0) - (mix[one] ?? 0));
    return first && second ? [first, second] : undefined;
}

/** Less than this much of a mix heals nobody, and doesn't let anyone aim at allies. */
const LEAST_HEALING = 0.01;

/** How much of a mix are types that heal, from 0 to 1. */
export function getHealingShare(mix: DamageMix): number {
    let share = 0;
    for (const type of HEALING_TYPES) share += mix[type] ?? 0;
    // Shares are divided, so exactly the least may be a hair less.
    return share >= LEAST_HEALING - 1e-9 ? share : 0;
}

/**
 * What a mix does to enemies: only its harmful types, as shares that add up to 1 again, and how much of
 * the whole they are.
 */
export function getHarm(mix: DamageMix): { types: DamageMix; share: number } {
    if (!HEALING_TYPES.some((type) => (mix[type] ?? 0) > 0)) return { types: mix, share: 1 };
    const types: Partial<Record<DamageType, number>> = {};
    for (const type of HARMFUL_TYPES) addMix(types, { [type]: mix[type] ?? 0 });
    const share = sumOf(types);
    if (share <= 0) return { types: {}, share: 0 };
    return {
        types: Object.fromEntries(Object.entries(types).map(([type, one]) => [type, one / share])),
        share,
    };
}

/** Of the types in a mix that heal, the one with the largest share. */
export const getMainHealing = (mix: DamageMix): HealingType =>
    HEALING_TYPES.reduce((main, type) => ((mix[type] ?? 0) > (mix[main] ?? 0) ? type : main));

/** Whether what someone does heals others, so that they can aim at them. */
export const canHeal = (content: Content, actor: Wearer): boolean =>
    getHealingShare(getDamageMix(content, actor)) > 0;

/**
 * What a skill deals is made of: its own type, if it has one, or else what the weapon whose turn it is deals. With
 * both as one, each has as much of a say as it brings damage, see `getSkillValues`. Without a weapon, it is
 * the average of both hands.
 */
export function getSkillMix(
    content: Content,
    actor: Wearer,
    skill: SkillName,
    turn: WeaponTurn,
    roll = 0.5,
): DamageMix {
    const own = content.skills[skill]?.damageType;
    if (own) return { [own]: 1 };
    if (!usesWeapons(content, skill)) return getDamageMix(content, actor);
    return blendMixes(
        listHeldAt(content, actor, skill, turn).map((held) => {
            const power = held?.weapon.power ?? 'attack';
            const amount = getPowerWith(content, actor, power, held?.weapon, roll);
            return {
                mix: toMix(getAlignmentWith(content, actor, held)),
                weight: amount * getPowerWorth(content, power),
            };
        }),
    );
}

/**
 * A skill's values as its user would use them: those it `scales` are what their share of a power
 * comes to. `roll` and `turn` are as in `getAttackDamage`. With both weapons as one, what grows with a weapon
 * is what each of them would make of it, added up, and what doesn't counts once.
 */
export function getSkillValues(
    content: Content,
    actor: Wearer,
    skill: SkillName,
    roll = 0.5,
    turn: WeaponTurn = 0,
): Readonly<Record<string, number>> {
    const { values = {}, scales = {}, adds } = content.skills[skill] ?? {};
    if (!adds && Object.keys(scales).length === 0) return values;
    const resolved: Record<string, number> = { ...values };
    // What it scales is only a share. Anything else is a number of its own, and grows on top.
    for (const name of Object.keys(scales)) resolved[name] = 0;
    for (const [hand, held] of listHeldAt(content, actor, skill, turn).entries())
        for (const [name, growth] of Object.entries(getGrowthWith(content, skill, held?.weapon)))
            for (const [place, { power, share }] of growth.entries()) {
                const isOfWeapon = power === 'attack' || (place === 0 && scales[name] === 'weapon');
                if (hand > 0 && !isOfWeapon) continue;
                resolved[name] =
                    (resolved[name] ?? 0) +
                    share * getPowerWith(content, actor, power, held?.weapon, roll);
            }
    return resolved;
}

/**
 * How much more damage a hit of this mix deals with these stats: might and what increases its types add up,
 * and then comes what multiplies.
 */
export function getIncrease(
    content: Pick<Content, 'levels'>,
    actor: Pick<Actor, 'experience'>,
    stats: Stats,
    mix: DamageMix,
): number {
    let increase = 1 + getPointShare(content, actor, stats.might);
    for (const [type, share] of Object.entries(mix) as [DamageType, number][])
        increase += stats[`${type}Increased`] * share;
    return Math.max(0, increase) * Math.max(0, 1 + stats.moreDamage);
}

/** How many times as long as usual their resistances and composure hold, by their fortitude. Never nothing. */
export const getFirmness = (content: Content, actor: Parameters<typeof getStats>[1]): number =>
    Math.max(0.1, 1 + getStats(content, actor).fortitude);
