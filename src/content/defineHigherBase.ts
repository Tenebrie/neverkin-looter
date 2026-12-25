import type { StatName } from '../sim/api.ts';
import { FLAT_STATS, getPowerFactor } from '../sim/api.ts';
import type { BaseItemDef } from './defineItem.ts';

// A weapon has one base for each stretch of item levels. What a base gives is the same at every level it
// drops at, so that players don't have to look for the same thing one level higher all the time.

/** The levels of the first base of a weapon. The second takes over after them. */
export const FIRST_LEVELS = { from: 1, to: 5 } as const;
const HIGHER_LEVELS = { from: FIRST_LEVELS.to + 1 } as const;

/** Whether a stat is an amount, which grows from one base to the next. Shares, resistances and seconds stay. */
const isAmount = (name: StatName) => FLAT_STATS.has(name) && name !== 'barrierSooner';

/** What each higher base was made from. Only for tools: in play, a base is a base. */
const lowerBases = new WeakMap<object, object>();

/** The definition that a higher base was worked out from, or undefined for any other item. */
export const getLowerBase = (def: object): object | undefined => lowerBases.get(def);

type Look = Required<Pick<BaseItemDef, 'name' | 'image'>> &
    Partial<Pick<BaseItemDef, 'flavor' | 'icon' | 'wornModel' | 'types' | 'weakType'>>;

/**
 * The base that takes over from another at higher levels: the same in everything but its look, with its
 * amounts grown to where it begins, see `getPowerFactor`.
 */
export function defineHigherBase<Lower extends BaseItemDef>(lower: Lower, look: Look) {
    const factor = getPowerFactor(HIGHER_LEVELS.from);
    const grow = (value: number) => Math.round(value * factor);
    const { weapon, stats } = lower as BaseItemDef;
    // A story is about one thing only, so the higher base has its own or none.
    const shared: BaseItemDef = { ...lower };
    delete shared.flavor;
    const higher = {
        ...(shared as Lower),
        ...look,
        dropLevels: HIGHER_LEVELS,
        ...(weapon && {
            weapon: {
                ...weapon,
                damage: { min: grow(weapon.damage.min), max: grow(weapon.damage.max) },
            },
        }),
        ...(stats && {
            stats: Object.fromEntries(
                (Object.entries(stats) as [StatName, number][]).map(([name, value]) => [
                    name,
                    isAmount(name) ? grow(value) : value,
                ]),
            ),
        }),
    };
    lowerBases.set(higher, lower);
    return higher;
}
