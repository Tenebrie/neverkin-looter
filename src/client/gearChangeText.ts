import type { Content } from '../sim/content.ts';
import type { GearChange } from './gearComparison.ts';
import { formatChange, GAINED, getStatName, LOST } from './statText.ts';

// How the changes that `gearComparison.ts` finds read in tooltips, one line for each.

/** A line about a change. It says whether it is good by its sign too, for those who don't see its colour. */
export interface GearChangeText {
    is: 'gain' | 'loss';
    /** Such as `+3` or `−30%`, or the sign alone for what is no number. */
    amount: string;
    /** What there is more or less of, which may mark keywords. */
    name: string;
    /** When it counts, if only sometimes, such as `while moving`. */
    condition?: string;
}

/** The words around a stat, without it. */
const readCondition = (text: string): string => text.replace('{stat}', '').trim();

/** What an affix does that only its text says, by how much more or less of that there is. */
function describeWords({
    describe,
    before,
    after,
}: Extract<GearChange, { about: 'words' }>): string | undefined {
    const [had, has] = [before, after].map(Math.round) as [number, number];
    if (had === 0 || has === 0) return describe(had + has);
    // Some say the same whatever they rolled.
    return describe(had) === describe(has) ? undefined : describe(Math.abs(has - had));
}

/** Nothing for a change that is too small to show. */
function describeChange(content: Content, change: GearChange): GearChangeText | undefined {
    const { about, before, after } = change;
    const is = after > before ? 'gain' : 'loss';
    const withSign = (name: string | undefined) =>
        name === undefined
            ? undefined
            : ({ is, amount: is === 'gain' ? GAINED : LOST, name } as const);
    if (about === 'effect') return withSign(`Effect of ${change.of}`);
    if (about === 'words') return withSign(describeWords(change));
    if (about === 'damagePerSecond') {
        const amount = formatChange(about, before, after);
        return amount === undefined ? undefined : { is, amount, name: 'DPS' };
    }
    const { stat, condition } = change;
    const amount = formatChange(stat, before, after);
    if (amount === undefined) return undefined;
    const name = getStatName(content, stat);
    return {
        ...{ is, amount, name },
        ...(condition !== undefined && { condition: readCondition(condition) }),
    };
}

/** Every change that shows, in their order. */
export const describeGearChanges = (
    content: Content,
    changes: readonly GearChange[],
): GearChangeText[] => changes.flatMap((change) => describeChange(content, change) ?? []);
