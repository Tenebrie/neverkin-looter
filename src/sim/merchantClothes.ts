import type { Account } from './accounts.ts';
import type { Rarity } from './affixes.ts';
import { getRarity, isUnique, RARITIES } from './affixes.ts';
import type { Content } from './content.ts';
import type { Item } from './items.ts';
import { getItemLevel } from './monsterDrops.ts';
import { getOpenRiftLevel } from './rift.ts';
import type { World } from './world.ts';

// Shopkeepers wear the best of what a player sold them, and a well-dressed one runs a better shop for
// that player. What they wear is worked out from what they kept and what can still be bought back.

/** Where they wear things. Their hands are busy, and none of them has a back like a deer's. */
const PLACES = ['head', 'torso', 'waist', 'hands', 'legs', 'feet'] as const;
type Place = (typeof PLACES)[number];

/** How much clothes matter to all shopkeepers. What each of them loves is in `ShopDef.loves`. */
export interface Fashion {
    /** How many levels higher something they love counts for them. */
    favouriteBonus: number;
    /** Whose clothes help every shop: it counts as dressed like this one, less the `penalty` in levels. */
    floor: { shop: string; penalty: number };
}

/** What each shopkeeper kept for good, by their shop. */
export type KeptClothes = Readonly<Record<string, readonly Item[]>>;

export interface Garment {
    place: Place;
    item: Item;
}

type Goods = Pick<Content, 'items' | 'trade'>;

/** Where a shopkeeper would wear this, or undefined for what they can't. */
function findPlace({ items }: Goods, { kind }: Item): Place | undefined {
    const def = items?.[kind];
    if (!def?.wornModel) return undefined;
    return PLACES.find((place) => [def.wornOn].flat().includes(place));
}

export function isLoved({ items = {}, trade }: Goods, shop: string, { kind }: Item): boolean {
    const def = items[kind];
    return def !== undefined && trade?.shops[shop]?.loves?.(def, kind) === true;
}

/** The level that something counts as for a shopkeeper. 0 for starting gear, which has none and costs nothing. */
function getAppeal(content: Goods, shop: string, item: Item): number {
    if (item.level === undefined) return 0;
    const bonus = content.trade?.fashion?.favouriteBonus ?? 0;
    return item.level + (isLoved(content, shop, item) ? bonus : 0);
}

const RARITY_ORDER = Object.keys(RARITIES) as Rarity[];
/** How rare something is, compared to others. Nothing is rarer than a unique. */
function getRank({ items }: Goods, item: Item): number {
    const def = items?.[item.kind];
    return def && isUnique(def) ? RARITY_ORDER.length : RARITY_ORDER.indexOf(getRarity(item));
}

/** The best of these for each place. Of two that are as good, the first. */
export function pickClothes(content: Goods, shop: string, from: readonly Item[]): Garment[] {
    const best = new Map<Place, Item>();
    const compare = (one: Item, other: Item) =>
        getAppeal(content, shop, one) - getAppeal(content, shop, other) ||
        getRank(content, one) - getRank(content, other);
    for (const item of from) {
        const place = findPlace(content, item);
        if (!place) continue;
        const worn = best.get(place);
        if (!worn || compare(item, worn) > 0) best.set(place, item);
    }
    return [...best].map(([place, item]) => ({ place, item }));
}

/** What a shopkeeper has to wear: what they kept, and what the player could still buy back. */
const listWardrobe = (
    { clothes, shelves }: Pick<Account, 'clothes' | 'shelves'>,
    shop: string,
): Item[] => [
    ...(clothes[shop] ?? []),
    ...(shelves[shop] ?? []).filter(({ from }) => from === 'player').map(({ item }) => item),
];

/** What a shopkeeper wears for the player whose account it is. */
export const getGarments = (
    content: Goods,
    account: Pick<Account, 'clothes' | 'shelves'>,
    shop: string,
): Garment[] => pickClothes(content, shop, listWardrobe(account, shop));

/** Whether a shopkeeper would put this on if it was sold to them. */
export const wouldWear = (
    content: Goods,
    account: Pick<Account, 'clothes' | 'shelves'>,
    shop: string,
    item: Item,
): boolean =>
    pickClothes(content, shop, [...listWardrobe(account, shop), item]).some(
        (garment) => garment.item === item,
    );

/** What everyone wears now, to keep for good. */
export const keepClothes = (
    content: Goods,
    account: Pick<Account, 'clothes' | 'shelves'>,
): KeptClothes =>
    Object.fromEntries(
        Object.keys(content.trade?.shops ?? {}).flatMap((shop) => {
            const kept = getGarments(content, account, shop).map(({ item }) => item);
            return kept.length > 0 ? [[shop, kept]] : [];
        }),
    );

/** The level of what a shopkeeper kept, on average over every place. */
const getOwnLevel = (content: Goods, clothes: KeptClothes, shop: string): number =>
    pickClothes(content, shop, clothes[shop] ?? []).reduce(
        (sum, { item }) => sum + getAppeal(content, shop, item),
        0,
    ) / PLACES.length;

/**
 * How well dressed a shopkeeper is, from 0 to 1, which makes for a better shop. 1 is everything they love,
 * at the level of what the highest open rift drops, so clothes go out of fashion as a player gets further.
 * Only what they kept for good counts, or one could dress them for a moment and buy everything back.
 */
export function getStyle(
    content: Content,
    world: Pick<World, 'openRiftLevel'>,
    clothes: KeptClothes,
    shop: string,
): number {
    const { fashion } = content.trade ?? {};
    if (!fashion) return 0;
    const { favouriteBonus, floor } = fashion;
    const level = Math.max(
        getOwnLevel(content, clothes, shop),
        getOwnLevel(content, clothes, floor.shop) - floor.penalty,
        0,
    );
    const newest = getItemLevel({ level: getOpenRiftLevel(content, world) });
    return Math.min(1, level / (newest + favouriteBonus));
}

/** A number between two, by how well dressed someone is. */
export const blend = (plain: number, dressedUp: number, style: number): number =>
    plain + (dressedUp - plain) * style;

export const blendRarities = (
    plain: Readonly<Record<Rarity, number>>,
    dressedUp: Readonly<Record<Rarity, number>>,
    style: number,
): Record<Rarity, number> => ({
    common: blend(plain.common, dressedUp.common, style),
    magic: blend(plain.magic, dressedUp.magic, style),
    rare: blend(plain.rare, dressedUp.rare, style),
    legendary: blend(plain.legendary, dressedUp.legendary, style),
});
