import type { AffixDef, AffixKind } from '../sim/affixes.ts';
import { canRollOn, getTier, isUnique, listAffixesFor } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { getOutfitItems } from '../content/defineOutfit.ts';
import { outfits } from '../content/allOutfits.ts';
import type { ItemDef } from '../sim/items.ts';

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

/** The name of the outfit that an item is a piece of. */
export const findOutfit = (id: string): string | undefined =>
    Object.values(outfits).find((outfit) => Object.hasOwn(getOutfitItems({ outfit }), id))?.name;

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

/** Affixes by their family, those of a kind together. */
export function groupByFamily(affixes: readonly Named<AffixDef>[]) {
    const byFamily = Map.groupBy(affixes, ([, { kind, family }]) => `${kind} ${family}`);
    return [...byFamily.values()].flatMap((members) => {
        const [first] = members;
        return first ? [{ kind: first[1].kind, family: first[1].family, members }] : [];
    });
}

/** How many families of a kind an item can have at a level. */
export const countFamilies = (
    content: Pick<Content, 'affixes'>,
    def: ItemDef,
    kind: AffixKind,
    level: number,
): number =>
    new Set(
        listAffixesFor(content, def)
            .filter(([, affix]) => affix.kind === kind && getTier(affix, level))
            .map(([, { family }]) => family),
    ).size;

/** Whether all items that are worn somewhere can have an affix, only some of them, or none. */
export function getCoverage(
    content: Pick<Content, 'items'>,
    affix: AffixDef,
    place: string,
): 'all' | 'some' | 'none' {
    const here = listItems(content).filter(([, def]) => getPlaces(def).includes(place));
    const able = here.filter(([, def]) => canRollOn(affix, def)).length;
    if (able === 0) return 'none';
    return able === here.length ? 'all' : 'some';
}

/** A word for people, such as `Main hand` for `mainHand`. */
export const toTitle = (name: string): string => {
    const words = name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Whether what is searched for is in any of these, each of its words by itself. */
export function matches(search: string, ...texts: readonly (string | undefined)[]): boolean {
    const text = texts.join(' ').toLowerCase().replaceAll('’', "'");
    const words = search.toLowerCase().replaceAll('’', "'").split(/\s+/);
    return words.every((word) => text.includes(word));
}
