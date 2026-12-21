import type { Content } from './content.ts';
import { getActorDef, getBuffDef } from './content.ts';
import type { Item, ItemDef } from './items.ts';
import { getItemDef } from './items.ts';
import { getWornItems } from './inventory.ts';
import type { Actor } from './world.ts';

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

/** Armor works against these. */
export const WEAPON_TYPES: readonly DamageType[] = ['physical', 'kinetic'];

export type ResistanceStat = `${DamageType}Resistance`;
export type IncreaseStat = `${DamageType}Increased`;

/** Everything that adds up. Shares are fractions: 0.1 is 10%. */
export type StatName =
    /** Flat, added to whatever the weapon rolls. */
    | 'attackDamage'
    /** Flat. Spells deal a share of it. */
    | 'spellPower'
    /** A share more damage of every kind. */
    | 'increased'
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
    /** Added to maximum health. */
    | 'health'
    /** Against physical and kinetic hits, better against small ones. */
    | 'armor'
    /** A second bar over health, that fills up again after a pause. */
    | 'barrier'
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
        'attackIncreased',
        'spellIncreased',
        'precision',
        'ferocity',
        'haste',
        'tempo',
        'movementSpeed',
        'health',
        'armor',
        'barrier',
        'regeneration',
        'fortitude',
        'restoration',
        ...DAMAGE_TYPES.flatMap((type) => [`${type}Resistance`, `${type}Increased`]),
    ].map((name) => [name, 0]),
) as Stats;

/** Stats that are counted as they are, rather than as shares. Resistances are in points too. */
export const FLAT_STATS: ReadonlySet<StatName> = new Set([
    'attackDamage',
    'spellPower',
    'health',
    'armor',
    'barrier',
    'regeneration',
]);

export const resistanceOf = (type: DamageType): ResistanceStat => `${type}Resistance`;

type Wearer = Pick<Actor, 'kind' | 'buffs'> & Partial<Pick<Actor, 'inventory'>>;

/** Each item it wears once, also those that fill several slots. */
const getWorn = (actor: Partial<Pick<Actor, 'inventory'>>): Item[] =>
    actor.inventory ? getWornItems(actor.inventory) : [];

const NOTHING_WORN = {};
type ByKind = Map<string, Stats>;
/** Buffs and inventories are replaced, never changed, so the same ones add up to the same. */
const cache = new WeakMap<Content, WeakMap<object, WeakMap<object, ByKind>>>();

/** Everything that the class, the items it wears and its buffs add up to. */
export function getStats(content: Content, actor: Wearer): Stats {
    const byBuffs = cache.get(content) ?? new WeakMap<object, WeakMap<object, ByKind>>();
    cache.set(content, byBuffs);
    const byWorn = byBuffs.get(actor.buffs) ?? new WeakMap<object, ByKind>();
    byBuffs.set(actor.buffs, byWorn);
    const worn = actor.inventory?.worn ?? NOTHING_WORN;
    const byKind = byWorn.get(worn) ?? new Map<string, Stats>();
    byWorn.set(worn, byKind);
    const known = byKind.get(actor.kind);
    if (known) return known;

    const sum: Record<string, number> = { ...ZERO };
    const add = (line: StatLine | undefined, times = 1) => {
        for (const [name, value] of Object.entries(line ?? {})) sum[name]! += value * times;
    };
    add(getActorDef(content, actor.kind).stats);
    for (const item of getWorn(actor)) add(getItemDef(content, item.kind).stats);
    for (const [name, { stacks }] of Object.entries(actor.buffs))
        add(getBuffDef(content, name).stats, stacks);
    const stats = sum as Stats;
    byKind.set(actor.kind, stats);
    return stats;
}

/** The weapons it wears, and so takes turns with. */
export function getWeapons(content: Content, actor: Wearer): ItemDef[] {
    return getWorn(actor)
        .map(({ kind }) => getItemDef(content, kind))
        .filter((def) => def.damage !== undefined);
}

/** How much faster two weapons swing than one. */
export const TWO_WEAPONS_SPEED = 1.3;

/** How fast its weapons attack, compared with bare hands. */
export function getWeaponSpeed(content: Content, actor: Wearer): number {
    const weapons = getWeapons(content, actor);
    if (weapons.length === 0) return 1;
    const mean = weapons.reduce((sum, { speed = 1 }) => sum + speed, 0) / weapons.length;
    return weapons.length > 1 ? mean * TWO_WEAPONS_SPEED : mean;
}

/**
 * What an attack deals before anything multiplies it: what the weapon rolls, from 0 to 1, and the
 * flat attack damage on top. With two weapons, `turn` decides whose turn it is.
 */
export function getAttackDamage(content: Content, actor: Wearer, roll = 0.5, turn = 0): number {
    const weapons = getWeapons(content, actor);
    const { min, max } = weapons[turn % Math.max(1, weapons.length)]?.damage ?? { min: 0, max: 0 };
    return min + (max - min) * roll + getStats(content, actor).attackDamage;
}

/** What one lane of a skill deals for each 1 of its share. */
export function getLanePower(
    content: Content,
    actor: Wearer,
    lane: Lane,
    roll = 0.5,
    turn = 0,
): number {
    return lane === 'attack'
        ? getAttackDamage(content, actor, roll, turn)
        : getStats(content, actor).spellPower;
}

/**
 * What its damage is made of, as shares that add up to 1. Its weapon gives its types, and other
 * items add theirs. With none, it deals what its kind does by nature.
 */
export function getDamageMix(content: Content, actor: Wearer): DamageMix {
    const weights: Partial<Record<DamageType, number>> = {};
    for (const item of getWorn(actor)) {
        for (const [type, weight] of Object.entries(getItemDef(content, item.kind).types ?? {}))
            weights[type as DamageType] = (weights[type as DamageType] ?? 0) + weight;
    }
    const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
    if (total <= 0) return getActorDef(content, actor.kind).types ?? { physical: 1 };
    return Object.fromEntries(
        Object.entries(weights).map(([type, weight]) => [type, weight / total]),
    );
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
    for (const [name, lane] of Object.entries(scales) as [string, Lane][])
        resolved[name] = (values[name] ?? 0) * getLanePower(content, actor, lane, roll, turn);
    return resolved;
}

/** How much more damage a hit of this mix deals, from what its user's stats increase. */
export function getIncrease(stats: Stats, lane: Lane | undefined, mix: DamageMix): number {
    let increase = 1 + stats.increased;
    if (lane) increase += stats[`${lane}Increased`];
    for (const [type, share] of Object.entries(mix) as [DamageType, number][])
        increase += stats[`${type}Increased`] * share;
    return Math.max(0, increase);
}
