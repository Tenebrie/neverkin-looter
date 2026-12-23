import { getPowerFactor } from './powerCurve.ts';
import type { AffixDef, TargetState } from './affixes.ts';
import { findAffixDef, getWearerState, readAffixState } from './affixes.ts';
import type { ActorDef, Content } from './content.ts';
import { getActorDef, getBuffDef } from './content.ts';
import type { Item, ItemDef } from './items.ts';
import { getItemDef } from './items.ts';
import type { Inventory } from './inventory.ts';
import { getWornItems } from './inventory.ts';
import type { WeaponDef } from './weapons.ts';
import { pickWeapons } from './weapons.ts';
import type { Actor, ActorIdentity } from './world.ts';

// The numbers that classes, items and buffs add up, and what they come to.

export const DAMAGE_TYPES = [
    'physical',
    'kinetic',
    'fire',
    'cold',
    'static',
    'nature',
    'force',
    'spirit',
] as const;

export type DamageType = (typeof DAMAGE_TYPES)[number];

/** How much of each type something deals. As weights, which are shared out. */
export type DamageMix = Readonly<Partial<Record<DamageType, number>>>;

/** What a skill grows with: the weapon, or spell power. */
export type Lane = 'attack' | 'spell';

/** The same as a skill can say it: `weapon` leaves it to the weapon its user holds, see `getLane`. */
export type SkillLane = Lane | 'weapon';

/** Armor works against these. */
export const WEAPON_TYPES: readonly DamageType[] = ['physical', 'kinetic'];

export type ResistanceStat = `${DamageType}Resistance`;
export type IncreaseStat = `${DamageType}Increased`;
export type BuildUpStat = `${DamageType}BuildUp`;

/** Everything that adds up. Shares are fractions: 0.1 is 10%. */
export type StatName =
    /** Flat, added to whatever the weapon rolls. */
    | 'attackDamage'
    /** Flat. Spells deal a share of it. */
    | 'spellPower'
    /** A share more damage of every kind. */
    | 'increased'
    /** A share more damage, after increases, which multiplies with other sources of it. */
    | 'moreDamage'
    | 'attackIncreased'
    | 'spellIncreased'
    | IncreaseStat
    /** The chance of a critical hit. */
    | 'precision'
    /** The extra damage of a critical hit: 0.5 is half as much again. */
    | 'ferocity'
    /** A share faster to use skills. */
    | 'haste'
    /** A share faster for cooldowns to recover: 1 is twice as fast. */
    | 'tempo'
    /** A share faster to walk: 0.1 is 10% faster. */
    | 'movementSpeed'
    /** A share faster for the dodge's cooldown to recover, on top of tempo. */
    | 'dodgeRecovery'
    /** A share closer that sleeping monsters let it come before they wake. */
    | 'stealth'
    /** A share more of the status that its hits of a type build up, such as burning for fire. */
    | BuildUpStat
    /** Added to maximum health. */
    | 'health'
    /** Against physical and kinetic hits, better against small ones. */
    | 'armor'
    /** A second bar over health, that fills up again after a pause. */
    | 'barrier'
    /** Seconds sooner that the barrier starts to fill up again after a hit. */
    | 'barrierSooner'
    /** Health per second. It also refills resistances. */
    | 'regeneration'
    /** A share more damage that each point of resistance holds. */
    | 'fortitude'
    /** A share faster for resistances to refill. */
    | 'restoration'
    /** In points, where 100 takes away all of a hit. Wears down as it does, see `defences.ts`. */
    | ResistanceStat;

export type StatLine = Readonly<Partial<Record<StatName, number>>>;

export type Stats = Readonly<Record<StatName, number>>;

const ZERO = Object.fromEntries(
    [
        'attackDamage',
        'spellPower',
        'increased',
        'moreDamage',
        'attackIncreased',
        'spellIncreased',
        'precision',
        'ferocity',
        'haste',
        'tempo',
        'movementSpeed',
        'dodgeRecovery',
        'stealth',
        'health',
        'armor',
        'barrier',
        'barrierSooner',
        'regeneration',
        'fortitude',
        'restoration',
        ...DAMAGE_TYPES.flatMap((type) => [
            `${type}Resistance`,
            `${type}Increased`,
            `${type}BuildUp`,
        ]),
    ].map((name) => [name, 0]),
) as Stats;

/** Stats that are counted as they are, rather than as shares. Resistances are in points too. */
export const FLAT_STATS: ReadonlySet<StatName> = new Set([
    'attackDamage',
    'spellPower',
    'health',
    'armor',
    'barrier',
    'barrierSooner',
    'regeneration',
]);

/** Stats that are amounts, so that they grow with the level of the item whose base gives them. */
const GROWING_STATS: ReadonlySet<StatName> = new Set([
    'attackDamage',
    'spellPower',
    'health',
    'armor',
    'barrier',
    'regeneration',
]);

/** Stats that multiply across sources instead of adding up: 20% more and 20% more are 44% more. */
export const MORE_STATS: ReadonlySet<StatName> = new Set(['moreDamage']);

export const resistanceOf = (type: DamageType): ResistanceStat => `${type}Resistance`;

type Wearer = ActorIdentity &
    Pick<Actor, 'buffs'> &
    Partial<Pick<Actor, 'inventory' | 'health' | 'pace'>>;

/** What decides which weapons someone holds. */
export type Wielder = ActorIdentity & Partial<Pick<Actor, 'inventory'>>;

/** Each item it wears once, also those that fill several slots. */
const getWorn = (actor: Partial<Pick<Actor, 'inventory'>>): Item[] =>
    actor.inventory ? getWornItems(actor.inventory) : [];

const grownDefs = new WeakMap<ItemDef, Map<number, ItemDef>>();

/**
 * The definition of an item, with its base's amounts as they are at its level, see `getPowerFactor`:
 * its damage and flat stats, in whole numbers. Worked out from the level, so that balance changes reach every item. An
 * item without a level counts as level 1.
 */
export function getGrownDef(content: Content, { kind, level = 1 }: Omit<Item, 'id'>): ItemDef {
    const def = getItemDef(content, kind);
    if (level === 1) return def;
    const byLevel = grownDefs.get(def) ?? new Map<number, ItemDef>();
    grownDefs.set(def, byLevel);
    const known = byLevel.get(level);
    if (known) return known;
    const factor = getPowerFactor(level);
    const { stats, weapon } = def;
    const grown: ItemDef = {
        ...def,
        ...(weapon && {
            weapon: {
                ...weapon,
                damage: {
                    min: Math.round(weapon.damage.min * factor),
                    max: Math.round(weapon.damage.max * factor),
                },
            },
        }),
        ...(stats && {
            stats: Object.fromEntries(
                (Object.entries(stats) as [StatName, number][]).map(([name, value]) => [
                    name,
                    GROWING_STATS.has(name) ? Math.round(value * factor) : value,
                ]),
            ),
        }),
    };
    byLevel.set(level, grown);
    return grown;
}

/** Adds a stat line to a sum, `times` over. Those in `MORE_STATS` multiply instead. */
function addStats(sum: Record<string, number>, line: StatLine | undefined, times = 1): void {
    for (const [name, value] of Object.entries(line ?? {})) {
        if (MORE_STATS.has(name as StatName))
            sum[name] = (1 + sum[name]!) * (1 + value) ** times - 1;
        else sum[name]! += value * times;
    }
}

/** An affix whose stats go by what holds now or by what it remembers, so they can't be kept. */
interface LiveAffix {
    item: Item;
    id: string;
    def: AffixDef;
    value: number;
}

/** The affixes of what it wears whose stats don't change while it wears them. */
const steadyCache = new WeakMap<object, [AffixDef, number][]>();
/** The others, which `getStats` asks again every time. */
const liveCache = new WeakMap<object, LiveAffix[]>();

function sortAffixes(content: Content, worn: Inventory['worn']) {
    const [steady, live]: [[AffixDef, number][], LiveAffix[]] = [[], []];
    for (const item of new Set(Object.values(worn))) {
        for (const { id, value } of item.affixes ?? []) {
            const def = findAffixDef(content, id);
            if (!def) continue;
            if (def.stats && !def.state) steady.push([def, value]);
            if (def.when || (def.stats && def.state)) live.push({ item, id, def, value });
        }
    }
    steadyCache.set(worn, steady);
    liveCache.set(worn, live);
}

const getSteadyAffixes = (content: Content, worn: Inventory['worn']) => {
    if (!steadyCache.has(worn)) sortAffixes(content, worn);
    return steadyCache.get(worn) ?? [];
};

const getLiveAffixes = (content: Content, worn: Inventory['worn']) => {
    if (!liveCache.has(worn)) sortAffixes(content, worn);
    return liveCache.get(worn) ?? [];
};

const NOTHING_WORN: Inventory['worn'] = {};
type ByDef = Map<ActorDef, Stats>;
/** Buffs and inventories are replaced, never changed, so the same ones add up to the same. */
const cache = new WeakMap<Content, WeakMap<object, WeakMap<object, ByDef>>>();
/** What the live affixes come to on top, by which of them hold and what they remember. */
const liveSums = new WeakMap<Stats, Map<string, Stats>>();
/** Old versions of what affixes remember never come back, so only the latest few are kept. */
const LIVE_SUMS_KEPT = 16;

/** What the class, the items it wears, their affixes that always hold and its buffs add up to. */
function getSteadyStats(content: Content, actor: Wearer): Stats {
    const byBuffs = cache.get(content) ?? new WeakMap<object, WeakMap<object, ByDef>>();
    cache.set(content, byBuffs);
    const byWorn = byBuffs.get(actor.buffs) ?? new WeakMap<object, ByDef>();
    byBuffs.set(actor.buffs, byWorn);
    const worn = actor.inventory?.worn ?? NOTHING_WORN;
    const def = getActorDef(content, actor);
    const byDef = byWorn.get(worn) ?? new Map<ActorDef, Stats>();
    byWorn.set(worn, byDef);
    const known = byDef.get(def);
    if (known) return known;

    const sum: Record<string, number> = { ...ZERO };
    addStats(sum, def.stats);
    for (const item of getWorn(actor)) addStats(sum, getGrownDef(content, item).stats);
    for (const [affix, value] of getSteadyAffixes(content, worn))
        addStats(sum, affix.stats?.(value, {}));
    for (const [name, { stacks }] of Object.entries(actor.buffs))
        addStats(sum, getBuffDef(content, name).stats, stacks);
    const stats = sum as Stats;
    byDef.set(def, stats);
    return stats;
}

/**
 * Its maximum health, from the health stat in these stats. `getMaxHealth` gives it from all of
 * them; conditions go by it before they add their own, which they could otherwise depend on.
 */
export function getMaxHealthFrom(content: Content, actor: Wearer, stats: Stats): number {
    let maxHealth = getActorDef(content, actor).maxHealth + stats.health;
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
        const itemDef = getGrownDef(content, item);
        add(itemDef.name, itemDef.stats);
        for (const { id, value } of item.affixes ?? []) {
            const affix = findAffixDef(content, id);
            if (!affix) continue;
            const state = readAffixState(affix, item, id);
            add(affix.name, affix.stats?.(value, state));
            if (affix.when && isHolding(content, actor, item, id))
                add(affix.name, affix.when.stats(value, state));
        }
    }
    for (const [name, { stacks }] of Object.entries(actor.buffs)) {
        const buff = getBuffDef(content, name);
        add(buff.name ?? name, buff.stats, stacks);
    }
    return sources;
}

/** Whether an affix's condition holds for its wearer now, as `getStats` asks it. */
export function isHolding(content: Content, actor: Wearer, item: Item, id: string): boolean {
    const def = findAffixDef(content, id);
    if (!def?.when) return true;
    const steady = getSteadyStats(content, actor);
    const wearer = getWearerState(actor, getMaxHealthFrom(content, actor, steady));
    return def.when.holds(wearer, readAffixState(def, item, id));
}

/**
 * Everything that the class, the items it wears, their affixes and its buffs add up to. Nothing
 * accumulates: conditional affixes are asked whether they hold every time, and what they come to is
 * kept only for as long as the same ones hold and remember the same.
 */
export function getStats(content: Content, actor: Wearer): Stats {
    const steady = getSteadyStats(content, actor);
    const live = getLiveAffixes(content, actor.inventory?.worn ?? NOTHING_WORN);
    if (live.length === 0) return steady;
    const wearer = getWearerState(actor, getMaxHealthFrom(content, actor, steady));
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
    const sum: Record<string, number> = { ...steady };
    live.forEach(({ item, id, def, value }, index) => {
        if (def.state) addStats(sum, def.stats?.(value, readAffixState(def, item, id)));
        const state = holding[index];
        if (state && def.when) addStats(sum, def.when.stats(value, state));
    });
    if (sums.size >= LIVE_SUMS_KEPT) sums.clear();
    sums.set(key, sum as Stats);
    return sum as Stats;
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
    for (const item of getWorn(actor)) {
        for (const { id, value } of item.affixes ?? []) {
            const afterDodge = findAffixDef(content, id)?.afterDodge;
            if (!afterDodge || seconds > afterDodge.seconds) continue;
            sum ??= { ...stats };
            addStats(sum, afterDodge.stats(value));
        }
    }
    return sum as Stats | undefined;
}

/**
 * Its stats for one hit against a target as it is now: these, and what its affixes add against
 * such a target, see `AffixDef.against`. Nothing if none of them do.
 */
export function getAgainstStats(
    content: Content,
    actor: Wearer,
    stats: Stats,
    target: () => TargetState,
): Stats | undefined {
    let sum: Record<string, number> | undefined;
    let state: TargetState | undefined;
    for (const item of getWorn(actor)) {
        for (const { id, value } of item.affixes ?? []) {
            const against = findAffixDef(content, id)?.against;
            if (!against) continue;
            state ??= target();
            if (!against.holds(state)) continue;
            sum ??= { ...stats };
            addStats(sum, against.stats(value));
        }
    }
    return sum as Stats | undefined;
}

/**
 * Its stats for the next hit of its skills that lands: these, and what its buffs add to it, see
 * `BuffDef.nextHit`. Nothing if no buff does. `spend` takes away the buffs that it counted.
 */
export function getNextHitStats(
    content: Content,
    actor: Wearer,
    stats: Stats,
    spend: (buff: string) => void,
): Stats | undefined {
    let sum: Record<string, number> | undefined;
    for (const name of Object.keys(actor.buffs)) {
        const nextHit = getBuffDef(content, name).nextHit;
        if (!nextHit) continue;
        sum ??= { ...stats };
        addStats(sum, nextHit);
        spend(name);
    }
    return sum as Stats | undefined;
}

/** An item that is a weapon. */
export type WeaponItemDef = ItemDef & { weapon: WeaponDef };

/** The weapons it holds and in which slot, in the order of its body's slots: the main hand first. */
function getHeldWeapons(content: Content, actor: Wielder) {
    const slots = getActorDef(content, actor).body?.slots ?? [];
    const placeOf = (item: Item) =>
        slots.findIndex(({ name }) => actor.inventory?.worn[name]?.id === item.id);
    return getWorn(actor)
        .map((item) => ({ def: getGrownDef(content, item), place: placeOf(item) }))
        .filter((one): one is { def: WeaponItemDef; place: number } => !!one.def.weapon)
        .sort((a, b) => a.place - b.place)
        .map(({ def, place }) => ({ def, weapon: def.weapon, slot: slots[place]?.name }));
}

/** The weapons it holds, as they are at their level, the main hand first. */
export const getWeapons = (content: Content, actor: Wielder): WeaponItemDef[] =>
    getHeldWeapons(content, actor).map(({ def }) => def);

/** The slot of the weapon whose turn it is with a skill. Undefined for bare hands. */
export function getSlotInTurn(
    content: Content,
    actor: Wielder,
    skill: string,
    turn: number,
): string | undefined {
    const { needs } = content.skills[skill] ?? {};
    const weapons = pickWeapons(getHeldWeapons(content, actor), needs) ?? [];
    return weapons[turn % Math.max(1, weapons.length)]?.slot;
}

/**
 * The weapons that one of its skills uses, see `pickWeapons`. Undefined if none it holds fits, so that
 * it can't use the skill.
 */
export const getWeaponsFor = (
    content: Content,
    actor: Wielder,
    skill: string | undefined,
): readonly WeaponItemDef[] | undefined =>
    pickWeapons(getWeapons(content, actor), content.skills[skill ?? '']?.needs);

/** Whose turn it is of the weapons that a skill uses. Undefined for bare hands. */
const getWeaponInTurn = (content: Content, actor: Wielder, skill: string, turn: number) => {
    const weapons = getWeaponsFor(content, actor, skill) ?? [];
    return weapons[turn % Math.max(1, weapons.length)]?.weapon;
};

/** How much faster two weapons swing than one. */
export const TWO_WEAPONS_SPEED = 1.3;

/** How fast its weapons attack, compared with bare hands: all of them, or those that a skill uses. */
export function getWeaponSpeed(content: Content, actor: Wielder, skill?: string): number {
    const weapons = getWeaponsFor(content, actor, skill) ?? [];
    if (weapons.length === 0) return 1;
    const mean = weapons.reduce((sum, { weapon }) => sum + (weapon.speed ?? 1), 0) / weapons.length;
    return weapons.length > 1 ? mean * TWO_WEAPONS_SPEED : mean;
}

/**
 * What an attack deals before anything multiplies it: what the weapon rolls, from 0 to 1, and the
 * flat attack damage on top. With two weapons, `turn` decides whose turn it is, see `Actor.swings`.
 * With a `skill`, only the weapons that it uses count.
 */
export function getAttackDamage(
    content: Content,
    actor: Wearer,
    roll = 0.5,
    turn = 0,
    skill = '',
): number {
    const { min, max } = getWeaponInTurn(content, actor, skill, turn)?.damage ?? { min: 0, max: 0 };
    return min + (max - min) * roll + getStats(content, actor).attackDamage;
}

/** What one lane of a skill deals for each 1 of its share. The rest is as in `getAttackDamage`. */
export function getLanePower(
    content: Content,
    actor: Wearer,
    lane: Lane,
    roll = 0.5,
    turn = 0,
    skill = '',
): number {
    return lane === 'attack'
        ? getAttackDamage(content, actor, roll, turn, skill)
        : getStats(content, actor).spellPower;
}

/**
 * The lane that a skill's `weapon` stands for: that of the weapon whose turn it is, or attacks for
 * bare hands. Whatever reads the lane of a skill or of its values goes through this.
 */
function resolveLane(
    content: Content,
    actor: Wielder,
    skill: string,
    lane: SkillLane,
    turn: number,
): Lane {
    if (lane !== 'weapon') return lane;
    return getWeaponInTurn(content, actor, skill, turn)?.power ?? 'attack';
}

/** What a skill grows with in its user's hands. `turn` is as in `getAttackDamage`. */
export function getLane(
    content: Content,
    actor: Wielder,
    skill: string,
    turn = 0,
): Lane | undefined {
    const lane = content.skills[skill]?.lane;
    return lane && resolveLane(content, actor, skill, lane, turn);
}

/** The same for each of the values that the skill `scales`. */
export function getScales(
    content: Content,
    actor: Wielder,
    skill: string,
    turn = 0,
): Readonly<Record<string, Lane>> {
    const scales = Object.entries(content.skills[skill]?.scales ?? {}) as [string, SkillLane][];
    return Object.fromEntries(
        scales.map(([name, lane]) => [name, resolveLane(content, actor, skill, lane, turn)]),
    );
}

/** Whether a skill goes by its user's weapons at all, and so takes turns with them. */
export function usesWeapons(content: Content, skill: string): boolean {
    const { lane, scales = {} } = content.skills[skill] ?? {};
    return [lane, ...Object.values(scales)].some((one) => one === 'attack' || one === 'weapon');
}

/** How much further its weapon makes a skill reach, see `WeaponDef.reach`. */
export function getReach(content: Content, actor: Wielder, skill: string, turn = 0): number {
    if (content.skills[skill]?.lane !== 'weapon') return 1;
    return getWeaponInTurn(content, actor, skill, turn)?.reach ?? 1;
}

const sumOf = (mix: DamageMix) => Object.values(mix).reduce((sum, share) => sum + share, 0);

/** Adds the shares of a mix to a sum, each times `part`. */
function addMix(sum: Partial<Record<DamageType, number>>, mix: DamageMix, part = 1): void {
    for (const [type, share] of Object.entries(mix) as [DamageType, number][])
        if (share > 0) sum[type] = (sum[type] ?? 0) + share * part;
}

/** What someone's damage is made of, by where it comes from. */
export interface Alignment {
    /** What items and affixes align them with. More than 1 in all if those add up to that. */
    own: DamageMix;
    /** What fills the rest up to 1, and gives way to any other. */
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
 * Items and affixes align their wearer with types, see `ItemDef.types`. What they leave of 100% goes to
 * the weak alignment of its weapons, or without one to what its kind deals by nature.
 */
export function getAlignment(content: Content, actor: Wearer): Alignment {
    const own: Partial<Record<DamageType, number>> = {};
    const weak: Partial<Record<DamageType, number>> = {};
    const weakTypes: DamageType[] = [];
    for (const { kind, affixes = [] } of getWorn(actor)) {
        const def = getItemDef(content, kind);
        addMix(own, def.types ?? {});
        if (def.weakType) weakTypes.push(def.weakType);
        for (const { id, value } of affixes)
            addMix(own, findAffixDef(content, id)?.types?.(value) ?? {});
    }
    const left = 1 - sumOf(own);
    if (left > 0) {
        const byNature = getNaturalTypes(content, actor) ?? { physical: 1 };
        // Two weapons share it.
        for (const type of weakTypes) addMix(weak, { [type]: 1 }, left / weakTypes.length);
        if (weakTypes.length === 0) addMix(weak, byNature, left / sumOf(byNature));
    }
    return { own, weak };
}

/**
 * What its damage is made of, as shares that add up to 1, see `getAlignment`. Above 100% nothing weak
 * is left, and the types share what there is.
 */
export function getDamageMix(content: Content, actor: Wearer): DamageMix {
    const { own, weak } = getAlignment(content, actor);
    const mix = { ...own };
    addMix(mix, weak);
    const total = sumOf(mix);
    return Object.fromEntries(Object.entries(mix).map(([type, share]) => [type, share / total]));
}

/** The type with the largest share. The first in `DAMAGE_TYPES` wins a tie. */
export function getMainType(mix: DamageMix): DamageType {
    let main: DamageType = 'physical';
    for (const type of DAMAGE_TYPES) if ((mix[type] ?? 0) > (mix[main] ?? 0)) main = type;
    return main;
}

/** A skill's own type, if it has one, or else the user's mix. */
export function getSkillMix(content: Content, actor: Wearer, skill: string): DamageMix {
    const own = content.skills[skill]?.damageType;
    return own ? { [own]: 1 } : getDamageMix(content, actor);
}

/**
 * A skill's values as its user would use them: those it `scales` are what their share of a lane
 * comes to. `roll` and `turn` are as in `getAttackDamage`.
 */
export function getSkillValues(
    content: Content,
    actor: Wearer,
    skill: string,
    roll = 0.5,
    turn = 0,
): Readonly<Record<string, number>> {
    const { values = {}, scales } = content.skills[skill] ?? {};
    if (!scales) return values;
    const resolved: Record<string, number> = { ...values };
    for (const [name, lane] of Object.entries(getScales(content, actor, skill, turn)))
        resolved[name] =
            (values[name] ?? 0) * getLanePower(content, actor, lane, roll, turn, skill);
    return resolved;
}

/** How much more damage a hit of this mix deals: what its user's stats increase, then what multiplies. */
export function getIncrease(stats: Stats, lane: Lane | undefined, mix: DamageMix): number {
    let increase = 1 + stats.increased;
    if (lane) increase += stats[`${lane}Increased`];
    for (const [type, share] of Object.entries(mix) as [DamageType, number][])
        increase += stats[`${type}Increased`] * share;
    return Math.max(0, increase) * Math.max(0, 1 + stats.moreDamage);
}
