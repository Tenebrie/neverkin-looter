import { isUnique, rollItem } from './affixes.ts';
import type { Rarity } from './affixes.ts';
import type { Content } from './content.ts';
import type { BetTable } from './gambling.ts';
import { listBets } from './gambling.ts';
import { findRoom } from './inventory.ts';
import { getItemLevel, pickByWeight } from './monsterDrops.ts';
import { getOpenRiftLevel } from './rift.ts';
import type { ShelfItem, Shelves, ShopDef, ShopStock } from './trading.ts';
import { getBuyingPrice } from './trading.ts';
import type { World } from './world.ts';

/** Rolls what a shop has. Something that there is no room for is left out. */
function rollShelf(content: Content, world: World, stock: ShopStock): ShelfItem[] {
    const { trade, items = {} } = content;
    if (!trade) return [];
    const { rng } = world;
    const level = getItemLevel({ level: getOpenRiftLevel(content, world) });
    const kinds = Object.entries(items).flatMap(([kind, def]) =>
        !isUnique(def) && stock.sells(def) ? [[kind, def.drop ?? 0] as const] : [],
    );
    const rarities = Object.entries(stock.rarities) as [Rarity, number][];
    const shelf: ShelfItem[] = [];
    for (let left = stock.count; left > 0; left--) {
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
    for (const kind of listBets(content)) {
        const item = { id: world.nextId++, kind, level };
        const spot = findRoom(content, 'shelf', shelf, item);
        const price = getBuyingPrice(trade, bets, item);
        if (spot) shelf.push({ item, ...spot, price, from: 'bet' });
    }
    return shelf;
}

const fillShelf = (content: Content, world: World, shop: ShopDef): ShelfItem[] => {
    if ('bets' in shop) return layOutBets(content, world, shop.bets);
    return shop.stock ? rollShelf(content, world, shop.stock) : [];
};

/** Rolls the shelves of every shop for one player, at the level of the highest open rift. */
export const rollShelves = (content: Content, world: World): Shelves =>
    Object.fromEntries(
        Object.entries(content.trade?.shops ?? {}).map(([name, shop]) => [
            name,
            fillShelf(content, world, shop),
        ]),
    );

/** Gives every player new shelves. What they sold is gone from them too. */
export function restockShops(content: Content, world: World): void {
    if (!world.accounts) return;
    world.accounts = Object.fromEntries(
        Object.entries(world.accounts).map(([id, account]) => [
            id,
            { ...account, shelves: rollShelves(content, world) },
        ]),
    );
}
