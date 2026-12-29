import type { AffixDef, AffixKind } from '../sim/affixes.ts';
import { getRollRange, isUnique, listAffixesFor } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { findStatRank } from '../client/statOrder.ts';
import type { Outfit } from '../content/defineOutfit.ts';
import { glossary } from '../content/glossary.ts';
import { outfits } from '../content/allOutfits.ts';
import { getLowerBase } from '../content/defineHigherBase.ts';
import { describeLevels, toWords } from '../net/workshopChangeText.ts';
import type { ItemDef } from '../sim/items.ts';
import { isOwnFamily } from './affixFamilies.ts';
import type { Outfits } from './implicitWords.ts';
import { getReach } from './reachableAffixes.ts';
import { getDropWeight } from '../sim/items.ts';
import type { StatName } from '../sim/stats.ts';
import { HARMFUL_TYPES, resistanceOf } from '../sim/stats.ts';
import { HIGHEST_ITEM_LEVEL } from '../sim/monsterDrops.ts';

// How the workshop sorts items and affixes. Which affixes an item can have, only `src/sim/affixes.ts`
// says.

export type Named<Def> = [id: string, def: Def];

export const listItems = ({ items = {} }: Pick<Content, 'items'>): Named<ItemDef>[] =>
    Object.entries(items);
export const listAffixes = ({ affixes = {} }: Pick<Content, 'affixes'>): Named<AffixDef>[] =>
    Object.entries(affixes);

/** Everywhere that an item is worn. */
export const getPlaces = ({ wornOn }: Pick<ItemDef, 'wornOn'>): readonly string[] =>
    [wornOn].flat();

/** Every place that some item is worn on, in the order that a body has them. */
export function listPlaces(content: Pick<Content, 'items' | 'bodies'>): string[] {
    const onBodies = Object.values(content.bodies ?? {}).flatMap(({ slots }) =>
        slots.map(({ takes }) => takes),
    );
    const worn = new Set(listItems(content).flatMap(([, def]) => getPlaces(def)));
    return [...new Set([...onBodies, ...worn])].filter((place) => worn.has(place));
}

/** An outfit by its name in the code. */
export const findOutfitById = (id: string): Outfit<string> | undefined =>
    Object.hasOwn(outfits, id) ? (outfits as Outfits)[id] : undefined;

/** The outfit that an item is a piece of. */
export const findOutfitOf = (item: string): Named<Outfit<string>> | undefined =>
    Object.entries<Outfit<string>>(outfits).find(([, outfit]) => Object.hasOwn(outfit.items, item));

/** The same, by what players call it. */
export const findOutfit = (item: string): string | undefined => findOutfitOf(item)?.[1].name;

/**
 * The stats that a base can have, which are those whose tooltip has an icon for them, in the order of the character sheet.
 * What a weapon says about itself has an icon too, and no place there.
 */
export const BASE_STATS: readonly StatName[] = [
    ...Object.entries(glossary)
        .filter(([name, entry]) => 'icon' in entry && findStatRank(name as StatName) !== undefined)
        .map(([name]) => name as StatName),
    ...HARMFUL_TYPES.map(resistanceOf),
].toSorted((a, b) => (findStatRank(a) ?? 0) - (findStatRank(b) ?? 0));

/** Every level that an item can have. */
export const LEVELS: readonly number[] = Array.from(
    { length: HIGHEST_ITEM_LEVEL },
    (_, index) => index + 1,
);

/** The levels at which an item drops, if it drops at all, however rarely. */
export const listLevels = ({ dropLevels }: Pick<ItemDef, 'dropLevels'>): number[] =>
    LEVELS.filter(
        (level) => getDropWeight({ drop: 1, ...(dropLevels && { dropLevels }) }, level) > 0,
    );

/** The same in words, or undefined if it is all of them. */
export function describeDropLevels(def: Pick<ItemDef, 'dropLevels'>): string | undefined {
    const levels = listLevels(def);
    const [from, to] = [levels[0], levels.at(-1)];
    if (levels.length === LEVELS.length) return undefined;
    return from === undefined || to === undefined ? 'no level' : describeLevels({ from, to });
}

/** A level that an item drops at: the wanted one, or else the closest. */
export const fitLevel = (def: Pick<ItemDef, 'dropLevels'>, wanted: number): number =>
    listLevels(def).toSorted((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))[0] ?? wanted;

/** The highest level that an item drops at, where the most affixes are open to it. */
export const getTopLevel = (def: Pick<ItemDef, 'dropLevels'>): number =>
    listLevels(def).at(-1) ?? HIGHEST_ITEM_LEVEL;

/** The bases below and above one, of which the higher is worked out from the lower. */
export function findRelatedBases(content: Pick<Content, 'items'>, id: string) {
    const all = listItems(content);
    const def = content.items?.[id];
    const lower = def && getLowerBase(def);
    return {
        lower: all.find(([, one]) => one === lower),
        higher: all.find(([, one]) => def !== undefined && getLowerBase(one) === def),
    };
}

/** Plain items first, then the pieces of outfits, then uniques. */
const rankItem = ([id, def]: Named<ItemDef>) =>
    isUnique(def) ? 2 : findOutfit(id) === undefined ? 0 : 1;

/** Items by the first place they are worn on. */
export const groupItems = (content: Pick<Content, 'items' | 'bodies'>) =>
    listPlaces(content)
        .map((place) => ({
            place,
            items: listItems(content)
                .filter(([, def]) => getPlaces(def)[0] === place)
                .sort((a, b) => rankItem(a) - rankItem(b)),
        }))
        .filter(({ items }) => items.length > 0);

/** Affixes by their family, prefixes first. New ones are with the others of their family. */
export function groupByFamily(affixes: readonly Named<AffixDef>[]) {
    const byFamily = Map.groupBy(affixes, ([, { kind, family }]) => `${kind} ${family}`);
    return [...byFamily.values()]
        .flatMap((members) => {
            const [first] = members;
            return first ? [{ kind: first[1].kind, family: first[1].family, members }] : [];
        })
        .sort((a, b) => Number(a.kind === 'suffix') - Number(b.kind === 'suffix'));
}

/** What a family is called, such as `Last orders`. */
export const getFamilyTitle = (family: string): string =>
    isOwnFamily(family) ? 'Without a family' : toTitle(family);

/** How many families of a kind an item can have at a level. */
export const countFamilies = (
    content: Pick<Content, 'affixes'>,
    def: ItemDef,
    kind: AffixKind,
    level: number,
): number =>
    new Set(
        listAffixesFor(content, def)
            .filter(([, affix]) => affix.kind === kind && getRollRange(affix, level))
            .map(([, { family }]) => family),
    ).size;

/**
 * Whether all items that are worn somewhere can have an affix, only some of them, only some once another
 * affix has altered them, or none.
 */
export function getCoverage(
    content: Pick<Content, 'items' | 'affixes'>,
    id: string,
    place: string,
): 'all' | 'some' | 'altered' | 'none' {
    const here = listItems(content).filter(([, def]) => getPlaces(def).includes(place));
    const able = here.flatMap(([, def]) =>
        getReach(content, def).affixes.filter((one) => one.id === id),
    );
    if (able.length === 0) return 'none';
    const count = able.filter(({ through }) => through.length === 0).length;
    if (count === 0) return 'altered';
    return count === here.length ? 'all' : 'some';
}

/** A word for people, such as `Main hand` for `mainHand`. */
export const toTitle = (name: string): string => {
    const words = toWords(name);
    return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Whether what is searched for is in any of these, each of its words by itself. */
export function matches(search: string, ...texts: readonly (string | undefined)[]): boolean {
    const text = texts.join(' ').toLowerCase().replaceAll('’', "'");
    const words = search.toLowerCase().replaceAll('’', "'").split(/\s+/);
    return words.every((word) => text.includes(word));
}
