import { isUnique, rollItem } from './affixes.ts';
import type { Rarity } from './affixes.ts';
import type { Content } from './content.ts';
import { findRoom } from './inventory.ts';
import { getItemLevel, pickByWeight } from './monsterDrops.ts';
import { getOpenRiftLevel } from './rift.ts';
import type { ShelfItem, Shelves, ShopStock } from './trading.ts';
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

/** Rolls the shelves of every shop for one player, at the level of the highest open rift. */
export const rollShelves = (content: Content, world: World): Shelves =>
    Object.fromEntries(
        Object.entries(content.trade?.shops ?? {}).map(([name, { stock }]) => [
            name,
            stock ? rollShelf(content, world, stock) : [],
        ]),
    );

/** Gives every player new shelves. What they sold is gone from them too, and what they bought is theirs to keep. */
export function restockShops(content: Content, world: World): void {
    if (!world.accounts) return;
    world.accounts = Object.fromEntries(
        Object.entries(world.accounts).map(([id, account]) => [
            id,
            { ...account, shelves: rollShelves(content, world), paid: {} },
        ]),
    );
}
