import type { EnemyCount } from '../expectedCurve.ts';
import type { MeasuredBuild } from '../measurements.ts';
import type { GearedLife } from './gearedLife.ts';

// Which of all players the number workshop shows with everything that they wear.

/** How many of the best are kept. */
export const BEST = 10;

/** Of players of the same class who want the same: the best ones, the one in the middle and the worst, by either fight. */
export function chooseBuilds(lives: readonly GearedLife[]): MeasuredBuild[] {
    const groups = Map.groupBy(lives, ({ kind, build }) => `${kind} ${build}`);
    return [...groups.values()].flatMap((alike) => {
        const sort = (enemies: EnemyCount) =>
            alike.toSorted((a, b) => b.damage[enemies] - a.damage[enemies]);
        const sorted = { 1: sort(1), 5: sort(5) };
        const isShown = (rank: number) =>
            rank <= BEST || rank === Math.ceil(alike.length / 2) || rank === alike.length;
        return sorted[1].flatMap((life, index): MeasuredBuild[] => {
            const ranks = { 1: index + 1, 5: sorted[5].indexOf(life) + 1 };
            if (!isShown(ranks[1]) && !isShown(ranks[5])) return [];
            const { kind, build, damage, secondsToDie, skills, worn } = life;
            return [{ kind, build, ranks, damage, secondsToDie, skills, worn }];
        });
    });
}
