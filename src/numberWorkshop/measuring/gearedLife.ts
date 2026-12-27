import type { Inventory } from '../../sim/inventory.ts';
import type { SkillName } from '../../sim/names.ts';
import type { DamageBySource } from '../damageSources.ts';
import type { Build, EnemyCount } from '../expectedCurve.ts';
import { BUILD_NAMES } from '../expectedCurve.ts';
import type { Gain } from '../measurements.ts';

// Players at one level whose gear is looked at closely, and how to compare them.

/** The highest that the game goes today, where players wear the most. */
export const TRIED_LEVEL = 10;

/** What someone deals to one enemy and to five while they wear this, and how long they last. */
export type Measure = (worn: Inventory['worn']) => Promise<Gain>;

export interface GearedLife {
    kind: string;
    build: Build;
    /** The builder and the spender that they use. */
    skills: readonly SkillName[];
    worn: Inventory['worn'];
    secondsToDie: number;
    /** The kinds of the weapons that they hold. */
    arms: readonly string[];
    /** Ids of affixes, and kinds of items. */
    wears: { affixes: readonly string[]; items: readonly string[] };
    damage: Readonly<Record<EnemyCount, number>>;
    sources: Readonly<Record<EnemyCount, DamageBySource>>;
    /** What everything that they tried came to. Empty if they tried nothing. */
    gains: Readonly<
        Record<'affixes' | 'items' | 'places' | 'arms', Readonly<Record<string, Gain>>>
    >;
}

export const average = (values: readonly number[]): number =>
    values.reduce((sum, value) => sum + value, 0) / values.length;

export const averageGains = (all: readonly Gain[]): Gain => {
    const mean = (part: keyof Gain) => average(all.map((gain) => gain[part]));
    return { 1: mean(1), 5: mean(5), survival: mean('survival') };
};

export const compareGains = (more: Gain, less: Gain): Gain => ({
    1: more[1] / less[1] - 1,
    5: more[5] / less[5] - 1,
    survival: more.survival / less.survival - 1,
});

export const averageByBuild = (
    all: readonly { build: Build; gain: Gain }[],
): Partial<Record<Build, Gain>> =>
    Object.fromEntries(
        BUILD_NAMES.flatMap((build) => {
            const gains = all.filter((one) => one.build === build).map(({ gain }) => gain);
            return gains.length > 0 ? [[build, averageGains(gains)] as const] : [];
        }),
    );

/**
 * Splits players into those who have something and those who don't: the share who do, and how much more they deal,
 * each next to the average of those of the same class who want the same.
 */
export function compareLives(lives: readonly GearedLife[]) {
    const relate = (life: GearedLife, enemies: EnemyCount) => {
        const alike = lives.filter(({ kind, build }) => kind === life.kind && build === life.build);
        return life.damage[enemies] / average(alike.map(({ damage }) => damage[enemies]));
    };
    const compared = lives.map((life) => ({ life, 1: relate(life, 1), 5: relate(life, 5) }));
    return (hasIt: (life: GearedLife) => boolean) => {
        const having = compared.filter(({ life }) => hasIt(life));
        const lacking = compared.filter(({ life }) => !hasIt(life));
        const tell = (enemies: EnemyCount) =>
            average(having.map((one) => one[enemies])) /
                average(lacking.map((one) => one[enemies])) -
            1;
        return {
            share: having.length / lives.length,
            having:
                having.length > 0 && lacking.length > 0
                    ? { havingIt: { 1: tell(1), 5: tell(5) } }
                    : {},
        };
    };
}
