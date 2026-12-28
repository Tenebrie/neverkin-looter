import type { SkillName } from './names.ts';
import type { ActorDef, Content } from './content.ts';
import type { Actor } from './world.ts';

// Levels follow from experience, and are never stored beside it. The numbers live in content.

/** How players level up, in one table, so that it is easy to tune. */
export interface LevelTable {
    /**
     * The total experience at which each level after the first begins. There are no levels beyond
     * these, and experience stops at the last.
     */
    thresholds: readonly number[];
    /** The level that new players start at. 1 if missing. */
    start?: number;
    /** What the health of a player's body is multiplied by at a level. It stays the same if missing. */
    health?: (level: number) => number;
    /**
     * The experience that a whole unit of monsters gives, see `getUnitShare`: by the ranks that kinds
     * and buffs give, see `ActorDef.loot`, of which the highest counts, or else as an ordinary one.
     */
    worth: { ordinary: number; ranks: Readonly<Record<string, number>> };
    /**
     * How much more a rift gives to whoever is 1, 2 and more levels below it, as shares such as 0.05, and how much
     * less to whoever is as far above it. The last goes for all that are further. Every rift gives the same, if missing.
     */
    distance?: readonly number[];
}

/** Absorbs floating point error, so that ten tenths of a unit are as good as a whole one. */
const TINY = 1e-6;

export const getHighestLevel = ({ thresholds }: LevelTable): number => thresholds.length + 1;

/** The total experience at which a level begins. */
export const getExperienceAt = ({ thresholds }: LevelTable, level: number): number =>
    level <= 1 ? 0 : (thresholds[level - 2] ?? thresholds.at(-1) ?? 0);

/** The level of an actor. Monsters have no experience, and so are at 1. */
export function getLevel(
    { levels }: Pick<Content, 'levels'>,
    { experience }: Partial<Pick<Actor, 'experience'>>,
): number {
    if (experience === undefined || !levels) return 1;
    return 1 + levels.thresholds.filter((from) => experience + TINY >= from).length;
}

/** What a rift of this level multiplies its experience by for someone of a level. 1 at their own. */
export function getExperienceFactor(
    { distance = [] }: Pick<LevelTable, 'distance'>,
    rift: number,
    level: number,
): number {
    const share = distance[Math.min(Math.abs(rift - level), distance.length) - 1] ?? 0;
    return 1 + Math.sign(rift - level) * share;
}

/** The level at which a skill of this kind of actor opens. 1 if it always is. */
export const getOpeningLevel = ({ opensAt }: Pick<ActorDef, 'opensAt'>, skill: SkillName): number =>
    opensAt?.[skill] ?? 1;
