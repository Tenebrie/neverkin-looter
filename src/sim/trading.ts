import type { Account } from './accounts.ts';
import { getAccountInReach } from './accounts.ts';
import type { Rarity } from './affixes.ts';
import { getRarity, isUnique } from './affixes.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { BagItem, Inventory, ItemAction } from './inventory.ts';
import { addToBag, changeInventory, findRoom } from './inventory.ts';
import type { BodyDef, Item, ItemDef } from './items.ts';
import type { BetTable } from './gambling.ts';
import type { Fashion } from './merchantClothes.ts';
import { pickClothes } from './merchantClothes.ts';
import { getPowerFactor } from './powerCurve.ts';
import type { Actor, World } from './world.ts';

// Buying and selling. Clients run the same rules to see the result at once. What shops stock is rolled
// on the server, see `shopStock.ts`, and the numbers live in content.

/** What a shop puts on its shelf when a boss dies. Never uniques. */
export interface ShopStock {
    /** Whether it deals in this kind of item. Of those, only what also drops is ever there. */
    sells: (def: ItemDef) => boolean;
    count: number;
    /** How often it has each rarity, as weights. */
    rarities: Readonly<Record<Rarity, number>>;
    /** How many times what an item is worth it asks for it. */
    markup: number;
    /** The same with a shopkeeper in the best of clothes. Without it, they are only for show. */
    dressedUp?: Pick<ShopStock, 'count' | 'rarities'>;
}

export type ShopDef = {
    /** Shown over its shelf. */
    name: string;
    /** What the shopkeeper would like to wear, in their words, as a hint at what they love. */
    wish?: string;
    /** Whether they love to wear this kind of item, see `Fashion`. */
    loves?: (def: ItemDef, kind: string) => boolean;
} & (
    | {
          /** Null for one that only buys. */
          stock: ShopStock | null;
      }
    /** Only takes bets, see `gambling.ts`. */
    | { bets: BetTable }
);

/** What things are worth and who deals in them, in one table, so that it is easy to tune. */
export interface TradeTable {
    /** What every shop pays for an item of level 1, in scrap. */
    worth: Readonly<Record<Rarity, number>>;
    shops: Readonly<Record<string, ShopDef>>;
    /** Without it, what shopkeepers wear changes nothing. */
    fashion?: Fashion;
}

/** Something on a shelf, and what it costs. */
export interface ShelfItem extends BagItem {
    readonly price: number;
    /**
     * Who put it there. What the player sold costs what they got for it, and so does what they `returned`
     * for what they had just paid. A `bet` only stands for what one gets, and stays on the shelf.
     */
    readonly from: 'shop' | 'player' | 'returned' | 'bet';
}

/** What is on the shelf of each shop, by its key in `TradeTable.shops`. */
export type Shelves = Readonly<Record<string, readonly ShelfItem[]>>;

const toScrap = (worth: number) => Math.max(1, Math.round(worth));

/**
 * What any shop pays for an item, which grows with its level like its affixes and
 * what can still be made of it. It takes a common one without
 * a level for nothing, as that is what players start with. Anything else without one dropped before items
 * had levels, and counts as level 1.
 */
export function getSellingPrice(
    { trade, items }: Pick<Content, 'trade' | 'items'>,
    item: Item,
): number {
    if (!trade) return 0;
    const rarity = getRarity(item);
    const def = items?.[item.kind];
    const isSpecial = rarity !== 'common' || (def !== undefined && isUnique(def));
    if (item.level === undefined && !isSpecial) return 0;
    return toScrap(trade.worth[rarity] * getPowerFactor(item.level ?? 1));
}

/** What a shop asks for an item of its own. */
export function getBuyingPrice(
    { worth }: TradeTable,
    { markup }: Pick<ShopStock, 'markup'>,
    { level = 1, ...item }: Omit<Item, 'id'>,
): number {
    return toScrap(worth[getRarity(item)] * getPowerFactor(level) * markup);
}

/** What a shop pays someone for something of theirs. */
export interface Offer {
    price: number;
    /** Whether they only just bought it, and get back what they paid. */
    isRefund: boolean;
}

/** What any shop pays someone for something of theirs: what it is worth, or what they just paid for it. */
export function getOffer(
    content: Pick<Content, 'trade' | 'items'>,
    { paid }: Pick<Account, 'paid'>,
    item: Item,
): Offer {
    const [worth, refund] = [getSellingPrice(content, item), paid[item.id] ?? 0];
    return refund > worth ? { price: refund, isRefund: true } : { price: worth, isRefund: false };
}

export type TradeAction = Extract<ItemAction, { type: 'sell' | 'buy' }>;

/**
 * Why nothing is bought or sold. `gone` is an item that isn't there, or no longer, and `noPlace` one that
 * can't go where the player wants it by hand.
 */
export type TradeProblem =
    'outOfReach' | 'gone' | 'tooExpensive' | 'noRoomInBag' | 'noPlace' | 'noRoomOnShelf';

/** Where something that is bought goes. */
type Destination = Extract<TradeAction, { type: 'buy' }>['to'];

/** A bet that is paid. Only the server can tell what comes of it. */
export interface PaidBet {
    shop: string;
    /** What stands for it on the shelf. */
    on: Item;
    to: Destination;
}

/** What someone carries, and what else they have. */
export interface Fortune {
    inventory: Inventory;
    account: Account;
    bet?: PaidBet;
}

/** Finds room for something that is sold. If there is none, what was sold first makes way for good. */
function makeRoom(content: Content, shelf: readonly ShelfItem[], item: Item) {
    let left = shelf;
    for (;;) {
        const spot = findRoom(content, 'shelf', left, item);
        if (spot) return { left, spot };
        const oldest = left.find(({ from }) => from === 'player' || from === 'returned');
        if (!oldest) return undefined;
        left = left.filter((one) => one !== oldest);
    }
}

/**
 * What someone carries once something they bought is where it goes. By hand it does what the same item in
 * their hand would, so whatever was in the way is held then.
 */
export function receive(
    content: Content,
    body: BodyDef,
    inventory: Inventory,
    item: Item,
    to: Destination,
): Inventory | TradeProblem {
    if (to === 'bag') return addToBag(content, inventory, item) ?? 'noRoomInBag';
    if (inventory.held) return 'noPlace';
    return changeInventory(content, body, { ...inventory, held: item }, to) ?? 'noPlace';
}

/**
 * Both after something was bought or sold, or why it can't be. The item and the scrap change hands in one
 * step, so that neither is ever lost or there twice.
 */
export function trade(
    content: Content,
    body: BodyDef,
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
        const received = receive(content, body, inventory, wanted.item, action.to);
        if (typeof received === 'string') return received;
        if (wanted.from === 'bet')
            return {
                ...{ inventory, account: { ...account, scrap: scrap - wanted.price } },
                bet: { shop: action.shop, on: wanted.item, to: action.to },
            };
        const left = shelf.filter((one) => one !== wanted);
        return {
            inventory: received,
            account: {
                ...{ ...account, scrap: scrap - wanted.price, shelves: putOnShelf(left) },
                paid: { ...account.paid, [wanted.item.id]: wanted.price },
            },
        };
    }
    const { held, ...rest } = inventory;
    const isHeld = held?.id === action.item;
    const sold = isHeld ? held : rest.bag.find(({ item }) => item.id === action.item)?.item;
    if (!sold) return 'gone';
    const { price, isRefund } = getOffer(content, account, sold);
    const room = makeRoom(content, shelf, sold);
    if (!room) return 'noRoomOnShelf';
    const paid = Object.fromEntries(
        Object.entries(account.paid).filter(([id]) => id !== `${sold.id}`),
    );
    const added: ShelfItem = {
        item: sold,
        ...room.spot,
        price,
        from: isRefund ? 'returned' : 'player',
    };
    // What makes way can't be bought back any more, but they may have it on.
    const gone = shelf.filter((one) => one.from === 'player' && !room.left.includes(one));
    const kept = [...(account.clothes[action.shop] ?? []), ...gone.map(({ item }) => item)];
    const clothes =
        gone.length === 0
            ? account.clothes
            : {
                  ...account.clothes,
                  [action.shop]: pickClothes(content, action.shop, kept).map(({ item }) => item),
              };
    return {
        inventory: isHeld
            ? rest
            : { ...inventory, bag: inventory.bag.filter(({ item }) => item !== sold) },
        account: {
            ...account,
            scrap: scrap + price,
            shelves: putOnShelf([...room.left, added]),
            clothes,
            paid,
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
    const { body } = getActorDef(content, actor);
    if (!inventory || !account || !body) return 'outOfReach';
    return trade(content, body, { inventory, account }, action);
}
