import type { Content } from './content.ts';
import { getLevel } from './levels.ts';
import { getPowerFactor } from './powerCurve.ts';
import type { Stats } from './stats.ts';
import type { Actor } from './world.ts';

// Might, precision, ferocity, haste and Healing Power are counted in points, which are worth less with each level of whoever
// has them. Rules go by the shares that they come to, and this is the only place that works those out.

/** The stats that are counted in points. */
export type PointStat = 'might' | 'precision' | 'ferocity' | 'haste' | 'tempo' | 'healingPower';

declare const counted: unique symbol;

/** An amount of points. No number to TypeScript, so that nothing can take it for a share. */
export interface Points {
    readonly [counted]: true;
}

/** How many points there are, to show them. */
export const countPoints = (points: Points): number => points as unknown as number;

/** What a point comes to at level 1. */
const SHARE_PER_POINT = 0.01;

type Levelled = Pick<Actor, 'experience'>;

/** The share that points come to for whoever has them: 0.18 for 18 points at level 1, or 36 at level 11. */
export const getPointShare = (
    content: Pick<Content, 'levels'>,
    actor: Levelled,
    points: Points,
): number => (countPoints(points) * SHARE_PER_POINT) / getPowerFactor(getLevel(content, actor));

/** The chance that a hit with these stats is critical: by nature, and from precision. */
export const getCriticalChance = (
    content: Pick<Content, 'levels'>,
    actor: Levelled,
    { criticalChance, precision }: Pick<Stats, 'criticalChance' | 'precision'>,
): number => criticalChance + getPointShare(content, actor, precision);

/** The extra damage of a critical hit with these stats: by nature, and from ferocity. 0.5 is half as much again. */
export const getCriticalDamage = (
    content: Pick<Content, 'levels'>,
    actor: Levelled,
    { criticalDamage, ferocity }: Pick<Stats, 'criticalDamage' | 'ferocity'>,
): number => criticalDamage + getPointShare(content, actor, ferocity);
