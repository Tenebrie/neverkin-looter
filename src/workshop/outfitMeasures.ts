import { listBaseStats } from '../client/statText.ts';
import type { Content } from '../sim/content.ts';
import type { BodyDef, SlotDef } from '../sim/items.ts';
import { fitsSlot } from '../sim/items.ts';
import type { StatLine, StatName } from '../sim/stats.ts';
import { BASE_STATS, getPlaces } from './catalogue.ts';
import type { LevelsValue } from '../net/workshopChanges.ts';
import type { Outfits, PlacedImplicit } from './implicitWords.ts';
import { listImplicits } from './implicitWords.ts';
import { getStatWorth, getWorthOf } from './itemMeasures.ts';

// What outfits come to as a whole, for comparing them.

/** What a piece is for, see "Numbers" in `docs/outfits.md`. Each outfit has one of these. */
export const DEFENCES = ['armor', 'evasion', 'barrier'] as const satisfies StatName[];
type Defence = (typeof DEFENCES)[number];

/** What clothes never give, as power comes from the class and its weapon. */
const POWERS: readonly StatName[] = ['attackDamage', 'spellPower'];
/** Where every outfit gives move speed and nothing else, which tells none of them apart. */
const FOOTWEAR: readonly string[] = ['feet', 'hooves'];

/** One stat of several, and how much of what they are worth together it makes up. */
export interface StatShare {
    stat: StatName;
    /** Its exact name, which is also the keyword that explains it. */
    name: string;
    amount: number;
    /** The same as tooltips write it. */
    text: string;
    share: number;
}

export interface MeasuredOutfit {
    /** Its name in the code. */
    id: string;
    name: string;
    kinds: readonly string[];
    levels: LevelsValue;
    /** Whether rifts go that far yet. */
    doesDrop: boolean;
    /** The one that it takes over from, if any. */
    follows?: string;
    /** The first of those that take over from each other. */
    line: string;
    /** How many came before it. */
    depth: number;
    /** What its pieces give one person, without those for feet and hooves. */
    stats: StatLine;
    /** In the order of its pieces. */
    implicits: readonly PlacedImplicit[];
}

/** What some pieces add up to. A kind that is worn twice counts twice. */
export function sumStats(content: Content, kinds: readonly string[]): StatLine {
    const sum: Partial<Record<StatName, number>> = {};
    for (const kind of kinds)
        for (const [stat, amount] of Object.entries(content.items?.[kind]?.stats ?? {}) as [
            StatName,
            number,
        ][])
            // Sums of shares stay as short as those are.
            sum[stat] = Number(((sum[stat] ?? 0) + amount).toFixed(6));
    return sum;
}

/** Stats in the order that tooltips have, by the workshop's yardstick for what they are worth. */
export function shareStats(content: Content, stats: StatLine): StatShare[] {
    const whole = getStatWorth({ stats });
    const { main, second, others } = listBaseStats(content, { stats });
    return [main, second, ...others].flatMap((one) => {
        if (!one) return [];
        const stat = one.stat as StatName;
        const amount = stats[stat] ?? 0;
        const share = whole === 0 ? 0 : getWorthOf(stat, amount) / whole;
        return [{ stat, name: one.name, amount, text: one.value, share }];
    });
}

/** A place on a body that takes clothes, and the piece that goes there, if the outfit has one. */
export interface WornPiece {
    slot: SlotDef;
    kind?: string;
}

/** What someone with this body wears of an outfit, in all places but those for weapons. */
export const listWorn = (
    content: Content,
    { slots }: Pick<BodyDef, 'slots'>,
    kinds: readonly string[],
): WornPiece[] =>
    slots
        .filter(({ takes }) => takes !== 'weapon')
        .map((slot) => {
            const kind = kinds.find((one) => {
                const def = content.items?.[one];
                return def && slot.grows === undefined && fitsSlot(def, slot);
            });
            return { slot, ...(kind !== undefined && { kind }) };
        });

/** What one person wears of an outfit, with whichever body wears the most of it, without what is for feet and hooves. */
function listForOne(content: Content, kinds: readonly string[]): string[] {
    const bodies = Object.values(content.bodies ?? {});
    const worn = bodies.map((body) =>
        listWorn(content, body, kinds).flatMap(({ slot, kind }) =>
            kind === undefined || FOOTWEAR.includes(slot.takes) ? [] : [kind],
        ),
    );
    return worn.toSorted((a, b) => b.length - a.length)[0] ?? [];
}

/** Every outfit, each right after the one that it takes over from. */
export function measureOutfits(content: Content, outfits: Outfits): MeasuredOutfit[] {
    const all = Object.entries(outfits);
    const measure = (
        [id, outfit]: (typeof all)[number],
        before: MeasuredOutfit | undefined,
    ): MeasuredOutfit[] => {
        const { name, kinds, items } = outfit;
        const [first] = Object.values(items);
        const measured: MeasuredOutfit = {
            ...{ id, name, kinds, levels: first?.dropLevels ?? { from: 1 } },
            doesDrop: first?.drop !== undefined,
            ...(before && { follows: before.id }),
            line: before?.line ?? id,
            depth: before ? before.depth + 1 : 0,
            stats: sumStats(content, listForOne(content, kinds)),
            implicits: listImplicits(content, outfit),
        };
        const next = all.filter(([, one]) => one.follows === outfit);
        return [measured, ...next.flatMap((one) => measure(one, measured))];
    };
    return all.filter(([, { follows }]) => !follows).flatMap((one) => measure(one, undefined));
}

/** A range of item levels, of which 0 is no bound. */
export interface LevelRange {
    from: number;
    to: number;
}

export const isInRange = ({ levels }: Pick<MeasuredOutfit, 'levels'>, range: LevelRange): boolean =>
    (levels.to ?? Infinity) >= range.from && (range.to === 0 || levels.from <= range.to);

export interface OutfitFilter extends LevelRange {
    /** Stats that it has, all of them. */
    having: readonly string[];
    implicit: '' | 'there' | 'missing';
}

export const filterOutfits = (
    all: readonly MeasuredOutfit[],
    filter: OutfitFilter,
): MeasuredOutfit[] =>
    all.filter(
        (outfit) =>
            isInRange(outfit, filter) &&
            filter.having.every((stat) => (outfit.stats[stat as StatName] ?? 0) !== 0) &&
            (filter.implicit === '' ||
                outfit.implicits.length > 0 === (filter.implicit === 'there')),
    );

/** What outfits can be sorted by besides their stats. */
const READ: Readonly<Record<string, (outfit: MeasuredOutfit) => number | string>> = {
    name: ({ name }) => name,
    level: ({ levels }) => levels.from,
    worth: getStatWorth,
};

/**
 * Sorted by their name, level, worth or a stat, with a `-` before it for the largest first. Those that take over from each other stay
 * together in that order, and go by whichever of them comes first. Without the stat, they are last either way.
 */
export function sortOutfits(all: readonly MeasuredOutfit[], sort: string): MeasuredOutfit[] {
    const by = sort.replace(/^-/, '') || 'level';
    const direction = sort.startsWith('-') ? -1 : 1;
    const read = Object.hasOwn(READ, by)
        ? READ[by]
        : ({ stats }: MeasuredOutfit) => stats[by as StatName];
    const compare = (a: number | string, b: number | string) =>
        direction *
        (typeof a === 'number' && typeof b === 'number' ? a - b : `${a}`.localeCompare(`${b}`));
    const lines = [...Map.groupBy(all, ({ line }) => line).values()].map((members) => ({
        members,
        first: members
            .flatMap((one) => read?.(one) ?? [])
            .toSorted(compare)
            .at(0),
    }));
    return lines
        .toSorted(({ first: a }, { first: b }) =>
            a === undefined || b === undefined
                ? Number(a === undefined) - Number(b === undefined)
                : compare(a, b),
        )
        .flatMap(({ members }) => members);
}

/** What an outfit can have beside its defence: a stat, any resistance, or nothing. */
export type Company = StatName | 'resistance' | 'nothing';

/** Every company, those that no outfit has too. Another defence counts, as a piece may have two. */
export const COMPANIES: readonly Company[] = [
    ...BASE_STATS.filter(
        (stat) =>
            !stat.endsWith('Resistance') && !POWERS.includes(stat) && stat !== 'movementSpeed',
    ).toSorted((a, b) => Number(isDefence(a)) - Number(isDefence(b))),
    'resistance',
    'nothing',
];

function isDefence(stat: StatName): stat is Defence {
    return DEFENCES.some((one) => one === stat);
}

/** What an outfit is for, and what else it gives. Undefined for one that defends in no way. */
export function pairStats(stats: StatLine): { defence: Defence; company: Company } | undefined {
    const ranked = (Object.entries(stats) as [StatName, number][])
        .filter(([, amount]) => amount !== 0)
        .toSorted((a, b) => getWorthOf(...b) - getWorthOf(...a))
        .map(([stat]) => stat);
    const defence = ranked.find(isDefence);
    if (!defence) return undefined;
    const other = ranked.find((stat) => stat !== defence);
    const company = other?.endsWith('Resistance') ? 'resistance' : (other ?? 'nothing');
    return { defence, company };
}

/** The outfits of each pair of stats, by `defence company`, and by `none` those that defend in no way. */
export const groupByPair = (
    all: readonly MeasuredOutfit[],
): ReadonlyMap<string, readonly MeasuredOutfit[]> =>
    Map.groupBy(all, ({ stats }) => {
        const pair = pairStats(stats);
        return pair ? `${pair.defence} ${pair.company}` : 'none';
    });

/** The implicits of other outfits on the same place as a piece, which nobody can wear at once with it. */
export const listRivals = (
    content: Content,
    all: readonly MeasuredOutfit[],
    { id, on }: { id: string; on: string | null },
): { outfit: MeasuredOutfit; implicit: PlacedImplicit }[] => {
    const placesOf = (kind: string | null) => {
        const def = kind === null ? undefined : content.items?.[kind];
        return def ? getPlaces(def) : [];
    };
    const places = placesOf(on);
    return all
        .filter((outfit) => outfit.id !== id)
        .flatMap((outfit) =>
            outfit.implicits
                .filter((one) => placesOf(one.on).some((place) => places.includes(place)))
                .map((implicit) => ({ outfit, implicit })),
        );
};
