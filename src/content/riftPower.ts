import type { BuffDef, SkillContext } from '../sim/api.ts';
import { getPowerFactor } from '../sim/api.ts';
import { SWARM_LEVEL } from './monsterPacks.ts';

/** What one more level multiplies by, so that stacks compound along the curve. */
const PER_LEVEL = getPowerFactor(2);

/** A stack for every level of the rift above the first, on everyone who lives in it. */
export const riftborn: BuffDef = {
    maxStacks: 1000,
    healthFactor: PER_LEVEL,
    damageDealt: PER_LEVEL,
};

/**
 * What to multiply the damage of a skill by that outlives its user. The dead have no buffs, so
 * nothing else counts the level of their rift any more. 1 while they live.
 */
export const getLostPower = ({ user, stacks }: Pick<SkillContext, 'user' | 'stacks'>): number =>
    user.health > 0 ? 1 : PER_LEVEL ** (stacks.riftborn ?? 0);

/** What a rift of this level does to its monsters, for whoever chooses it. */
export function describeRiftPower(level: number): string {
    if (level < SWARM_LEVEL) return 'A few rats, and worse further in';
    const more = Math.round((getPowerFactor(level) - 1) * 100);
    const stronger = `monsters are ${more}% stronger`;
    return level === SWARM_LEVEL ? `The rats come in swarms, and ${stronger}` : `The ${stronger}`;
}
