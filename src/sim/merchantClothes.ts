import type { Account } from './accounts.ts';
import type { Rarity } from './affixes.ts';
import { getRarity, isUnique, RARITIES } from './affixes.ts';
import type { Content } from './content.ts';
import type { Item } from './items.ts';
import { getItemLevel } from './monsterDrops.ts';
import { getNextRiftLevel } from './rift.ts';
import type { World } from './world.ts';

// Shopkeepers wear the best of what a player sold them. That is only for show, but for what they love: in that,
// they run a better shop for that player. What they wear is worked out from what they kept and what can still be
// bought back.

/** Where they wear things. Their hands are busy, and none of them has a back like a deer's. */
const PLACES = ['head', 'torso', 'waist', 'hands', 'legs', 'feet'] as const;
type Place = (typeof PLACES)[number];

/** How much the clothes they love matter to all shopkeepers. What each of them loves is in `ShopDef.loves`. */
export interface Fashion {
    /** How many levels higher than it is something they love counts. */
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

/**
 * How much something does for the shop of whoever wears it, in levels. 0 for what they don't love, and for starting
 * gear, which has no level and costs nothing.
 */
function getBoost(content: Goods, shop: string, item: Item): number {
    if (item.level === undefined || !isLoved(content, shop, item)) return 0;
    return item.level + (content.trade?.fashion?.favouriteBonus ?? 0);
}

const RARITY_ORDER = Object.keys(RARITIES) as Rarity[];
/** How rare something is, compared to others. Nothing is rarer than a unique. */
function getRank({ items }: Goods, item: Item): number {
    const def = items?.[item.kind];
    return def && isUnique(def) ? RARITY_ORDER.length : RARITY_ORDER.indexOf(getRarity(item));
}

/**
 * The best of these for each place: what does most for the shop, so that selling them anything else never makes it
 * worse, and else the highest level. Of two that are as good, the first.
 */
export function pickClothes(content: Goods, shop: string, from: readonly Item[]): Garment[] {
    const best = new Map<Place, Item>();
    const compare = (one: Item, other: Item) =>
        getBoost(content, shop, one) - getBoost(content, shop, other) ||
        (one.level ?? 0) - (other.level ?? 0) ||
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

/** Whether a shopkeeper would put this on if it was sold to them, and run a better shop in it. */
export const wouldLoveToWear = (
    content: Goods,
    account: Pick<Account, 'clothes' | 'shelves'>,
    shop: string,
    item: Item,
): boolean =>
    getBoost(content, shop, item) > 0 &&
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

/** What the clothes that a shopkeeper kept do for a shop, on average over every place. */
const getOwnBoost = (content: Goods, clothes: KeptClothes, shop: string): number =>
    pickClothes(content, shop, clothes[shop] ?? []).reduce(
        (sum, { item }) => sum + getBoost(content, shop, item),
        0,
    ) / PLACES.length;

/**
 * How well dressed a shopkeeper is in what they love, from 0 to 1, which makes for a better shop. 1 is all of it,
 * at the level of what the next rift to complete drops, so clothes go out of fashion as a player gets further.
 * Only what they kept for good counts, or one could dress them for a moment and buy everything back.
 */
export function getStyle(
    content: Content,
    world: Pick<World, 'completedRiftLevel'>,
    clothes: KeptClothes,
    shop: string,
): number {
    const { fashion } = content.trade ?? {};
    if (!fashion) return 0;
    const { favouriteBonus, floor } = fashion;
    const level = Math.max(
        getOwnBoost(content, clothes, shop),
        getOwnBoost(content, clothes, floor.shop) - floor.penalty,
        0,
    );
    const newest = getItemLevel({ level: getNextRiftLevel(content, world) });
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
