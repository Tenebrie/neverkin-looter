import type { AffixDef } from '../../sim/affixes.ts';
import type { ActorDef, Content } from '../../sim/content.ts';
import type { StatLine, StatName } from '../../sim/stats.ts';
import { getRiftsForLevel } from '../../content/levelPace.ts';

// The game with what would make measuring it hard to follow taken out of it. All other rules stay.

/** Stands still and does nothing, however much it takes. */
export const POST = 'measuredPost';
/** Someone to attack, without anything that protects them. */
export const VICTIM = 'measuredVictim';
/** So much that nothing kills them. */
export const ENDLESS = 1e9;

/** What a condition's stats count for, whether it holds or not. The user's rule, to keep it simple. */
const CONDITIONAL = 0.5;

/** An affix whose conditional stats always count, for half of what is written. */
export function flattenAffix(affix: AffixDef): AffixDef {
    const { when, afterDodge, against, ...rest } = affix;
    if (!when && !afterDodge && !against) return affix;
    return {
        ...rest,
        stats(value, state) {
            const sum: Partial<Record<StatName, number>> = { ...affix.stats?.(value, state) };
            const lines: (StatLine | undefined)[] = [
                when?.stats(value, state),
                afterDodge?.stats(value),
                against?.stats(value),
            ];
            for (const line of lines)
                for (const [name, amount] of Object.entries(line ?? {}) as [StatName, number][])
                    sum[name] = (sum[name] ?? 0) + amount * CONDITIONAL;
            return sum;
        },
    };
}

/** Whether an affix adds to anything that is measured here. */
export const countsForNothing = (affix: AffixDef): boolean =>
    (['stats', 'when', 'afterDodge', 'against', 'power', 'types'] as const).every(
        (part) => affix[part] === undefined,
    );

const STILL = { radius: 0.5, moveSpeed: 0, acceleration: 1, maxHealth: ENDLESS, skills: [] };

/** The game to measure, in which levels go on up to `highest`, each after as many rifts as they should take. */
export function createPlainContent(content: Content, highest: number): Content {
    const thresholds: number[] = [];
    for (let level = 1; level < highest; level++)
        thresholds.push((thresholds.at(-1) ?? 0) + getRiftsForLevel(level));
    const affixes = Object.fromEntries(
        Object.entries(content.affixes ?? {}).map(([id, affix]) => [id, flattenAffix(affix)]),
    );
    const post: ActorDef = { ...STILL, team: 'monsters' };
    const victim: ActorDef = { ...STILL, team: 'players' };
    return {
        ...content,
        affixes,
        actors: { ...content.actors, [POST]: post, [VICTIM]: victim },
        ...(content.levels && { levels: { ...content.levels, thresholds } }),
    };
}
