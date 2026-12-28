import type { FightDamage, MeasuredPlayer, Spread } from '../measurements.ts';
import { averageSources } from '../damageSources.ts';
import type { EnemyCount } from '../expectedCurve.ts';
import { average } from './gearedLife.ts';
import type { LifeAtLevel } from './measureLife.ts';
import { averageStats } from './measureLife.ts';

/** The value below which this share of them lies, between the two next to it. */
function findQuantile(sorted: readonly number[], share: number): number {
    const place = share * (sorted.length - 1);
    const [low, high] = [sorted[Math.floor(place)] ?? 0, sorted[Math.ceil(place)] ?? 0];
    return low + (high - low) * (place % 1);
}

export function spreadOut(values: readonly number[]): Spread {
    const sorted = values.toSorted((a, b) => a - b);
    return {
        low: findQuantile(sorted, 0.1),
        typical: findQuantile(sorted, 0.5),
        high: findQuantile(sorted, 0.9),
        most: sorted.at(-1) ?? 0,
    };
}

/** What many lives of the same kind of player came to. */
export function summariseLives(
    who: Pick<MeasuredPlayer, 'kind' | 'build'>,
    lives: readonly (readonly LifeAtLevel[])[],
): MeasuredPlayer {
    const rows = (lives[0] ?? []).map(({ level }, index) => ({
        level,
        all: lives.flatMap((life) => life[index] ?? []),
    }));
    const damageOf = (all: readonly LifeAtLevel[], enemies: EnemyCount): FightDamage => {
        const spread = (part: keyof FightDamage) =>
            spreadOut(all.flatMap(({ damage }) => damage?.[enemies][part] ?? []));
        return {
            average: spread('average'),
            bestSecond: spread('bestSecond'),
            bestFive: spread('bestFive'),
        };
    };
    const sourcesOf = (all: readonly LifeAtLevel[], enemies: EnemyCount) =>
        averageSources(all.flatMap(({ damage }) => damage?.[enemies].sources ?? []));
    return {
        ...who,
        levels: rows.map(({ level, all }) => ({
            level,
            damage: { 1: damageOf(all, 1), 5: damageOf(all, 5) },
            sources: { 1: sourcesOf(all, 1), 5: sourcesOf(all, 5) },
            secondsToDie: spreadOut(all.map(({ secondsToDie }) => secondsToDie)),
        })),
        gear: rows.map(({ level, all }) => {
            // All of them level up at the same pace, so they clear a rift there or none does.
            const worn = all.flatMap((one) => one.worn ?? []);
            return {
                level,
                ...(worn.length > 0 && { worn: average(worn) }),
                stats: averageStats(all.map(({ stats }) => stats)),
                perRift: averageStats(all.map(({ perRift }) => perRift)),
            };
        }),
    };
}
