import type { BuffDef, SkillContext } from '../sim/api.ts';
import { getPowerFactor } from '../sim/api.ts';
import { places } from './allPlaces.ts';
import type { PlaceDef } from './definePlace.ts';
import { difficultyBuffs, getDifficultyFactors } from './difficulties.ts';
import { isAnyoneNew } from './riftCasts.ts';
import { goingEasy } from './warnedAttacks.ts';

/** What one more level multiplies by, so that stacks compound along the curve. */
const PER_LEVEL = getPowerFactor(2);

/** A stack for every level of the rift above the first, on everyone who lives in it. */
export const riftborn: BuffDef = {
    maxStacks: 1000,
    healthFactor: PER_LEVEL,
    damageDealt: PER_LEVEL,
    passesOn: true,
};

/** Everything that a rift gives those who live in it for its level and its difficulty. */
const riftBuffs = Object.entries<BuffDef>({ riftborn, ...difficultyBuffs });

/** What the rift of someone multiplies their damage by, who has so many stacks of each buff. */
export const getRiftDamage = (getStacks: (name: string) => number | undefined): number =>
    riftBuffs.reduce(
        (product, [name, { damageDealt = 1 }]) => product * damageDealt ** (getStacks(name) ?? 0),
        1,
    );

/**
 * What to multiply the damage of a skill by that outlives its user. The dead have no buffs, so
 * nothing else counts their rift any more. 1 while they live.
 */
export function getLostPower(
    { user, stacks }: Pick<SkillContext, 'user' | 'stacks'>,
    { isWarned = false } = {},
): number {
    if (user.health > 0) return 1;
    const { warnedDealt = 1 } = goingEasy;
    const eased = isWarned ? warnedDealt ** (stacks.goingEasy ?? 0) : 1;
    return getRiftDamage((name) => stacks[name]) * eased;
}

/** What a rift of this level and difficulty does to its monsters, for whoever chooses it. */
export function describeRiftPower(level: number, difficulty?: string): string {
    if (level === 1) return 'A few rats, and worse further in';
    const { health, damage } = getDifficultyFactors(level, difficulty);
    const toMore = (factor: number) => Math.round((getPowerFactor(level) * factor - 1) * 100);
    const stronger = `+${toMore(health)}% health and +${toMore(damage)}% damage`;
    // Nobody knows which place it will be.
    const isNew = Object.values<PlaceDef>(places).some(
        (place) => place.opens === 'byChance' && isAnyoneNew(place.monsters, level),
    );
    return isNew ? `Something new, with ${stronger}` : `Monsters have ${stronger}`;
}
