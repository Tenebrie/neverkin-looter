import type { ItemDef, StatLine, StatName } from '../sim/api.ts';
import { FLAT_STATS, getPowerFactor } from '../sim/api.ts';
import type { BaseItemDef } from './defineItem.ts';
import { riftLevels } from './riftLevels.ts';

// Weapons and clothes have one base for each stretch of item levels. What a base gives is the same at every level it
// drops at, so that players don't have to look for the same thing one level higher all the time.

// They are the only steps up in attack damage and spell power, which no affix gives, as anything without
// them would be worthless then. So a player's power goes up in leaps, at the level where a new base begins.

/** The levels of the first bases. The second ones take over after them. */
export const FIRST_LEVELS = { from: 1, to: 7 } as const;
export const HIGHER_LEVELS = { from: FIRST_LEVELS.to + 1 } as const;
/** The levels of the third ones. Rifts don't go that far yet, so nothing drops there, see `hasDrops`. */
export const THIRD_LEVELS = { from: 11 } as const;

type BaseLevels = NonNullable<ItemDef['dropLevels']>;
/** One generation of bases after the other, each worked out from the first. */
const GENERATIONS: readonly BaseLevels[] = [FIRST_LEVELS, HIGHER_LEVELS, THIRD_LEVELS];

/** The levels of the bases that come after so many others of theirs. */
export function getBaseLevels(before: number): BaseLevels {
    const levels = GENERATIONS[before];
    if (!levels) throw new Error(`Only ${GENERATIONS.length} generations of bases have levels`);
    return levels;
}

/** Whether rifts go as far as bases of these levels. Until they do, those can be given and worn, and never drop. */
export const hasDrops = ({ from }: BaseLevels): boolean => from <= riftLevels.highest;

/**
 * How much more attack damage and spell power a base gives than the first one. Half of what a player starts
 * with is their class's own and stays, so weapons grow for both, and all of it together follows
 * `getPowerFactor`.
 */
const getWeaponFactor = (level: number): number => 2 * getPowerFactor(level) - 1;
const POWERS: ReadonlySet<StatName> = new Set(['attackDamage', 'spellPower']);

/** Stats that are counted as they are and still no amounts, as they count something. */
const NO_AMOUNTS: ReadonlySet<StatName> = new Set(['evasionCharges']);
/** Whether a stat is an amount, which grows from one base to the next. Shares, resistances and counts stay. */
const isAmount = (name: StatName) => FLAT_STATS.has(name) && !NO_AMOUNTS.has(name);

/** What each higher base was made from. Only for tools: in play, a base is a base. */
const lowerBases = new WeakMap<object, object>();

/** Remembers which one a higher base was worked out from. */
export const setLowerBase = (def: object, lower: object): void => void lowerBases.set(def, lower);

/** The definition that a higher base was worked out from, or undefined for any other item. */
export const getLowerBase = (def: object): object | undefined => lowerBases.get(def);

type Look = Required<Pick<BaseItemDef, 'name' | 'image'>> &
    Partial<Pick<BaseItemDef, 'flavor' | 'icon' | 'wornModel' | 'types' | 'weakType'>>;

/** What a base gives if it begins at a level, worked out from the first one: its amounts have grown. */
export function growBase<Weapon extends NonNullable<ItemDef['weapon']>>(
    { weapon, stats }: { weapon?: Weapon; stats?: StatLine },
    level: number,
) {
    const power = getWeaponFactor(level);
    const growStat = (name: StatName, value: number) => {
        if (!isAmount(name)) return value;
        return Math.round(value * (POWERS.has(name) ? power : getPowerFactor(level)));
    };
    return {
        ...(weapon && {
            weapon: {
                ...weapon,
                damage: {
                    min: Math.round(weapon.damage.min * power),
                    max: Math.round(weapon.damage.max * power),
                },
            },
        }),
        ...(stats && {
            stats: Object.fromEntries(
                (Object.entries(stats) as [StatName, number][]).map(([name, value]) => [
                    name,
                    growStat(name, value),
                ]),
            ),
        }),
    };
}

/**
 * The base that takes over from another at higher levels: the same in everything but its look, with its
 * amounts grown to where it begins.
 */
export function defineHigherBase<Lower extends BaseItemDef>(lower: Lower, look: Look) {
    // A story is about one thing only, so the higher base has its own or none.
    const shared: BaseItemDef = { ...lower };
    delete shared.flavor;
    const higher = {
        ...(shared as Lower),
        ...look,
        dropLevels: HIGHER_LEVELS,
        ...growBase(lower, HIGHER_LEVELS.from),
    };
    setLowerBase(higher, lower);
    return higher;
}
