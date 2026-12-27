import type { BuffDef, SkillContext } from '../sim/api.ts';
import { getPowerFactor } from '../sim/api.ts';
import { places } from './allPlaces.ts';
import type { PlaceDef } from './definePlace.ts';
import { isAnyoneNew } from './riftCasts.ts';

/** What one more level multiplies by, so that stacks compound along the curve. */
const PER_LEVEL = getPowerFactor(2);

/** A stack for every level of the rift above the first, on everyone who lives in it. */
export const riftborn: BuffDef = {
    maxStacks: 1000,
    healthFactor: PER_LEVEL,
    damageDealt: PER_LEVEL,
    passesOn: true,
};

/**
 * What to multiply the damage of a skill by that outlives its user. The dead have no buffs, so
 * nothing else counts the level of their rift any more. 1 while they live.
 */
export const getLostPower = ({ user, stacks }: Pick<SkillContext, 'user' | 'stacks'>): number =>
    user.health > 0 ? 1 : PER_LEVEL ** (stacks.riftborn ?? 0);

/** What a rift of this level does to its monsters, for whoever chooses it. */
export function describeRiftPower(level: number): string {
    if (level === 1) return 'A few rats, and worse further in';
    const more = Math.round((getPowerFactor(level) - 1) * 100);
    const stronger = `${more}% stronger`;
    // Nobody knows which place it will be.
    const isNew = Object.values<PlaceDef>(places).some(
        (place) => place.opens === 'byChance' && isAnyoneNew(place.monsters, level),
    );
    return isNew ? `Something new, and ${stronger}` : `Monsters are ${stronger}`;
}
