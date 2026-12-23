import type { Account } from './accounts.ts';
import { getAccountInReach } from './accounts.ts';
import type { Rarity } from './affixes.ts';
import { getRarity } from './affixes.ts';
import type { Content } from './content.ts';
import type { BagItem, Inventory, ItemAction } from './inventory.ts';
import { addToBag, findRoom } from './inventory.ts';
import type { Item, ItemDef } from './items.ts';
import { getPowerFactor } from './powerCurve.ts';
import type { Actor, World } from './world.ts';

// Buying and selling. Clients run the same rules to see the result at once. What shops stock is rolled
// on the server, see `shopStock.ts`, and the numbers live in content.

/** What a shop puts on its shelf after each rift. Never uniques. */
export interface ShopStock {
    /** Whether it deals in this kind of item. Of those, only what also drops is ever there. */
    sells: (def: ItemDef) => boolean;
    count: number;
    /** How often it has each rarity, as weights. */
    rarities: Readonly<Record<Rarity, number>>;
    /** How many times what an item is worth it asks for it. */
    markup: number;
}

export interface ShopDef {
    /** Shown over its shelf. */
    name: string;
    /** Null for one that only buys. */
    stock: ShopStock | null;
}

/** What things are worth and who deals in them, in one table, so that it is easy to tune. */
export interface TradeTable {
    /** What every shop pays for an item of level 1, in scrap. */
    worth: Readonly<Record<Rarity, number>>;
    shops: Readonly<Record<string, ShopDef>>;
}

/** Something on a shelf, and what it costs. */
export interface ShelfItem extends BagItem {
    readonly price: number;
    /** Who put it there. What the player sold costs what they got for it. */
    readonly from: 'shop' | 'player';
}

/** What is on the shelf of each shop, by its key in `TradeTable.shops`. */
export type Shelves = Readonly<Record<string, readonly ShelfItem[]>>;

const toScrap = (worth: number) => Math.max(1, Math.round(worth));

/**
 * What any shop pays for an item, which grows with its level like its power. Nothing for one without a
 * level: only what players start with has none, as whatever drops or is on a shelf was rolled at one.
 */
export function getSellingPrice({ trade }: Pick<Content, 'trade'>, item: Item): number {
    if (!trade || item.level === undefined) return 0;
    return toScrap(trade.worth[getRarity(item)] * getPowerFactor(item.level));
}

/** What a shop asks for an item of its own. */
export function getBuyingPrice(
    { worth }: TradeTable,
    { markup }: Pick<ShopStock, 'markup'>,
    { level = 1, ...item }: Omit<Item, 'id'>,
): number {
    return toScrap(worth[getRarity(item)] * getPowerFactor(level) * markup);
}

export type TradeAction = Extract<ItemAction, { type: 'sell' | 'buy' }>;

/** Why nothing is bought or sold. `gone` is an item that isn't there, or no longer. */
export type TradeProblem =
    'outOfReach' | 'gone' | 'worthless' | 'tooExpensive' | 'noRoomInBag' | 'noRoomOnShelf';

/** What someone carries, and what else they have. */
export interface Fortune {
    inventory: Inventory;
    account: Account;
}

/** Finds room for something that is sold. If there is none, what was sold first makes way for good. */
function makeRoom(content: Content, shelf: readonly ShelfItem[], item: Item) {
    let left = shelf;
    for (;;) {
        const spot = findRoom(content, 'shelf', left, item);
        if (spot) return { left, spot };
        const oldest = left.find(({ from }) => from === 'player');
        if (!oldest) return undefined;
        left = left.filter((one) => one !== oldest);
    }
}

/**
 * Both after something was bought or sold, or why it can't be. The item and the scrap change hands in one
 * step, so that neither is ever lost or there twice.
 */
export function trade(
    content: Content,
    { inventory, account }: Fortune,
    action: TradeAction,
): Fortune | TradeProblem {
    const { scrap, shelves } = account;
    const shelf = shelves[action.shop] ?? [];
    const putOnShelf = (now: readonly ShelfItem[]) => ({ ...shelves, [action.shop]: now });
    if (action.type === 'buy') {
        const wanted = shelf.find(({ item }) => item.id === action.item);
        if (!wanted) return 'gone';
        if (wanted.price > scrap) return 'tooExpensive';
        const filled = addToBag(content, inventory, wanted.item);
        if (!filled) return 'noRoomInBag';
        const left = shelf.filter((one) => one !== wanted);
        return {
            inventory: filled,
            account: { ...account, scrap: scrap - wanted.price, shelves: putOnShelf(left) },
        };
    }
    const { held, ...rest } = inventory;
    const isHeld = held?.id === action.item;
    const sold = isHeld ? held : rest.bag.find(({ item }) => item.id === action.item)?.item;
    if (!sold) return 'gone';
    const price = getSellingPrice(content, sold);
    if (price === 0) return 'worthless';
    const room = makeRoom(content, shelf, sold);
    if (!room) return 'noRoomOnShelf';
    const added: ShelfItem = { item: sold, ...room.spot, price, from: 'player' };
    return {
        inventory: isHeld
            ? rest
            : { ...inventory, bag: inventory.bag.filter(({ item }) => item !== sold) },
        account: {
            ...account,
            scrap: scrap + price,
            shelves: putOnShelf([...room.left, added]),
        },
    };
}

/** What buying or selling would do for someone where they stand, or why it can't be done. */
export function planTrade(
    content: Content,
    world: Pick<World, 'plainEntities' | 'actors' | 'accounts'>,
    actor: Actor,
    action: TradeAction,
): Fortune | TradeProblem {
    const { inventory } = actor;
    const screen = { opens: 'shop', shop: action.shop } as const;
    const account = getAccountInReach(content, world, actor, screen);
    if (!inventory || !account) return 'outOfReach';
    return trade(content, { inventory, account }, action);
}
