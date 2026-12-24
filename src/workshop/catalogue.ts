import type { AffixDef, AffixKind } from '../sim/affixes.ts';
import { canRollOn, getTier, isUnique, listAffixesFor } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { getOutfitItems } from '../content/defineOutfit.ts';
import { outfits } from '../content/allOutfits.ts';
import { getLowerBase } from '../content/defineHigherBase.ts';
import { describeLevels, toWords } from '../net/workshopChangeText.ts';
import type { ItemDef } from '../sim/items.ts';
import { getDropWeight } from '../sim/items.ts';
import { HIGHEST_ITEM_LEVEL } from '../sim/monsterDrops.ts';
import { hasTag } from '../sim/weapons.ts';
import type { WeaponDef } from '../sim/weapons.ts';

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

/** Every tag that a weapon has, from its kind to its traits. */
export const listTagsOf = (weapon: WeaponDef): string[] =>
    [
        ...new Set([
            ...[weapon.kind, weapon.fights, 'melee', 'ranged', weapon.power],
            ...(weapon.tags ?? []),
        ]),
    ].filter((tag) => hasTag(weapon, tag));

/** Every tag that some weapon has. */
export const listWeaponTags = (content: Pick<Content, 'items'>): string[] => [
    ...new Set(listItems(content).flatMap(([, { weapon }]) => (weapon ? listTagsOf(weapon) : []))),
];

/** Every trait that some weapon has beside its kind. */
export const listTraits = (content: Pick<Content, 'items'>): string[] => [
    ...new Set(listItems(content).flatMap(([, { weapon }]) => weapon?.tags ?? [])),
];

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
    const words = toWords(name);
    return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Whether what is searched for is in any of these, each of its words by itself. */
export function matches(search: string, ...texts: readonly (string | undefined)[]): boolean {
    const text = texts.join(' ').toLowerCase().replaceAll('’', "'");
    const words = search.toLowerCase().replaceAll('’', "'").split(/\s+/);
    return words.every((word) => text.includes(word));
}
