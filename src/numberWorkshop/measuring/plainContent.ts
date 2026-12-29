import type { AffixDef } from '../../sim/affixes.ts';
import type { ActorDef, Content } from '../../sim/content.ts';
import type { StatLine, StatName } from '../../sim/stats.ts';
import type { ItemDef } from '../../sim/items.ts';
import { getLowerBase, growBase } from '../../content/defineHigherBase.ts';
import { getRiftsForLevel } from '../../content/levelPace.ts';
import { EXPERIENCE_PER_RIFT } from '../../content/levelTable.ts';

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
        stats(value, state, power) {
            const sum: Partial<Record<StatName, number>> = {
                ...affix.stats?.(value, state, power),
            };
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

/** Where the bases after the second are planned to begin, up to the highest level that players will have. */
const PLANNED = [12, 16, 21];
/** How many levels each lasts after those. */
const BASE_LEVELS = 5;

/** The levels at which bases begin that the game doesn't have yet. */
const listLaterLevels = (highest: number): number[] => {
    const last = PLANNED.at(-1)!;
    const count = Math.max(0, Math.floor((highest - last) / BASE_LEVELS));
    const further = Array.from({ length: count }, (_, index) => last + (index + 1) * BASE_LEVELS);
    return [...PLANNED, ...further].filter((level) => level <= highest);
};
/** The first base of the same weapon, for every base. */
const firstBases = new WeakMap<object, object>();

/**
 * Items with more bases of each weapon, see `listLaterLevels`. The game has two for the levels of its rifts, and is
 * planned to go on like that.
 */
function addLaterBases(items: Readonly<Record<string, ItemDef>>, highest: number) {
    const all: Record<string, ItemDef> = { ...items };
    for (const [kind, higher] of Object.entries(items)) {
        const first = getLowerBase(higher) as ItemDef | undefined;
        // What doesn't drop yet isn't measured either.
        if (!first || !higher.drop) continue;
        const later = listLaterLevels(highest);
        const add = (name: string, from: number, def: ItemDef) => {
            const next = later.find((level) => level > from);
            const dropLevels = { from, ...(next !== undefined && { to: next - 1 }) };
            all[name] = { ...def, dropLevels };
            firstBases.set(all[name], first);
        };
        firstBases.set(first, first);
        const { from } = higher.dropLevels ?? { from: 1 };
        add(kind, from, higher);
        for (const level of later)
            add(`${kind}${level}`, level, { ...higher, ...growBase(first, level) });
    }
    return all;
}

/** The bases that begin to drop at a level, each with the first one of the same weapon. */
export const listNewBases = ({ items = {} }: Content, level: number) =>
    Object.entries(items).flatMap(([kind, def]) => {
        const first = firstBases.get(def);
        return first && level > 1 && def.dropLevels?.from === level ? [{ kind, first }] : [];
    });

export const getFirstBase = ({ items = {} }: Content, kind: string): object | undefined =>
    firstBases.get(items[kind] ?? {});

const STILL = { radius: 0.5, moveSpeed: 0, acceleration: 1, maxHealth: ENDLESS, skills: [] };

/** The game to measure, in which levels go on up to `highest`, each after as many rifts as they should take. */
export function createPlainContent(content: Content, highest: number): Content {
    const thresholds: number[] = [];
    for (let level = 1; level < highest; level++)
        thresholds.push((thresholds.at(-1) ?? 0) + getRiftsForLevel(level) * EXPERIENCE_PER_RIFT);
    const affixes = Object.fromEntries(
        Object.entries(content.affixes ?? {}).map(([id, affix]) => [id, flattenAffix(affix)]),
    );
    const post: ActorDef = { ...STILL, team: 'monsters' };
    const victim: ActorDef = { ...STILL, team: 'players' };
    return {
        ...content,
        affixes,
        items: addLaterBases(content.items ?? {}, highest),
        actors: { ...content.actors, [POST]: post, [VICTIM]: victim },
        ...(content.levels && { levels: { ...content.levels, thresholds } }),
    };
}
