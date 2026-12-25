import { isUnique, rollItem } from './affixes.ts';
import type { Rarity } from './affixes.ts';
import type { Content } from './content.ts';
import type { BetTable } from './gambling.ts';
import { listBets } from './gambling.ts';
import { getDropWeight } from './items.ts';
import { findRoom } from './inventory.ts';
import { getItemLevel, pickByWeight } from './monsterDrops.ts';
import { getOpenRiftLevel } from './rift.ts';
import type { ShelfItem, Shelves, ShopDef, ShopStock } from './trading.ts';
import { getBuyingPrice } from './trading.ts';
import type { World } from './world.ts';
import type { Account } from './accounts.ts';
import { blend, blendRarities, getStyle, keepClothes } from './merchantClothes.ts';

/**
 * Rolls what a shop has. Something that there is no room for is left out. `style` is how well dressed the
 * shopkeeper is, see `getStyle`.
 */
function rollShelf(content: Content, world: World, stock: ShopStock, style: number): ShelfItem[] {
    const { trade, items = {} } = content;
    if (!trade) return [];
    const { rng } = world;
    const level = getItemLevel({ level: getOpenRiftLevel(content, world) });
    const kinds = Object.entries(items).flatMap(([kind, def]) =>
        !isUnique(def) && stock.sells(def) ? [[kind, getDropWeight(def, level)] as const] : [],
    );
    const { dressedUp = stock } = stock;
    const rarities = Object.entries(blendRarities(stock.rarities, dressedUp.rarities, style)) as [
        Rarity,
        number,
    ][];
    const count = Math.round(blend(stock.count, dressedUp.count, style));
    const shelf: ShelfItem[] = [];
    for (let left = count; left > 0; left--) {
        const [rarity, kind] = [pickByWeight(rng, rarities), pickByWeight(rng, kinds)];
        if (rarity === undefined || kind === undefined) continue;
        const item = { id: world.nextId++, ...rollItem(content, kind, level, rarity, rng) };
        const spot = findRoom(content, 'shelf', shelf, item);
        const price = getBuyingPrice(trade, stock, item);
        if (spot) shelf.push({ item, ...spot, price, from: 'shop' });
    }
    return shelf;
}

/** One of everything that a gambler takes bets on. */
function layOutBets(content: Content, world: World, bets: BetTable): ShelfItem[] {
    const { trade } = content;
    if (!trade) return [];
    const level = getItemLevel({ level: getOpenRiftLevel(content, world) });
    const shelf: ShelfItem[] = [];
    for (const kind of listBets(content, level)) {
        const item = { id: world.nextId++, kind, level };
        const spot = findRoom(content, 'shelf', shelf, item);
        const price = getBuyingPrice(trade, bets, item);
        if (spot) shelf.push({ item, ...spot, price, from: 'bet' });
    }
    return shelf;
}

/** What it has for now, and what it never runs out of. */
function fillShelf(content: Content, world: World, shop: ShopDef, style: number): ShelfItem[] {
    const shelf =
        'bets' in shop
            ? layOutBets(content, world, shop.bets)
            : shop.stock
              ? rollShelf(content, world, shop.stock, style)
              : [];
    for (const [kind, price] of Object.entries(shop.supplies ?? {})) {
        const item = { id: world.nextId++, kind };
        const spot = findRoom(content, 'shelf', shelf, item);
        if (spot) shelf.push({ item, ...spot, price, from: 'supply' });
    }
    return shelf;
}

/**
 * Rolls the shelves of every shop for one player, at the level of the highest open rift, and by what
 * the shopkeepers have kept to wear.
 */
export const rollShelves = (content: Content, world: World, clothes: Account['clothes']): Shelves =>
    Object.fromEntries(
        Object.entries(content.trade?.shops ?? {}).map(([name, shop]) => [
            name,
            fillShelf(content, world, shop, getStyle(content, world, clothes, name)),
        ]),
    );

/** Gives every player new shelves. What they sold is gone from them, but for what shopkeepers wear. */
export function restockShops(content: Content, world: World): void {
    if (!world.accounts) return;
    world.accounts = Object.fromEntries(
        Object.entries(world.accounts).map(([id, account]) => {
            const clothes = keepClothes(content, account);
            return [id, { ...account, clothes, shelves: rollShelves(content, world, clothes) }];
        }),
    );
}
