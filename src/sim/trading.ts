import type { Account } from './accounts.ts';
import { getAccountInReach } from './accounts.ts';
import type { Rarity } from './affixes.ts';
import { getRarity, isUnique } from './affixes.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { BuffName } from './names.ts';
import { getCount } from './stacks.ts';
import type { BagItem, Inventory, ItemAction } from './inventory.ts';
import { addToBag, changeInventory, getWornItems } from './inventory.ts';
import type { BodyDef, BuyerDef, Item, ItemDef } from './items.ts';
import { getItemDef } from './items.ts';
import type { BetTable } from './gambling.ts';
import type { Fashion } from './merchantClothes.ts';
import { getPowerFactor } from './powerCurve.ts';
import { findSoldSpot } from './shelfPages.ts';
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
    /** Kinds of item that it never runs out of, and what each costs in scrap. */
    supplies?: Readonly<Record<string, number>>;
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
     * for what they had just paid. A `bet` and a `supply` only stand for what one gets, and stay on the shelf.
     */
    readonly from: 'shop' | 'player' | 'returned' | 'bet' | 'supply';
}

/** Whether it is still there once it is bought. */
export const staysOnShelf = ({ from }: Pick<ShelfItem, 'from'>): boolean =>
    from === 'bet' || from === 'supply';

/** What is on the shelf of each shop, by its key in `TradeTable.shops`. See `listShelfPages` for where. */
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
    if (def?.memento) return def.memento.worth * getCount(item);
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
export type TradeProblem = 'outOfReach' | 'gone' | 'tooExpensive' | 'noRoomInBag' | 'noPlace';

/** Where something that is bought goes. */
type Destination = Extract<TradeAction, { type: 'buy' }>['to'];

/** Something that is paid and has yet to be made. Only the server does that, and rolls what comes of a bet. */
export interface PaidOrder {
    isBet: boolean;
    shop: string;
    /** What stands for it on the shelf. */
    on: Item;
    to: Destination;
}

/** What someone carries, and what else they have. */
export interface Fortune {
    inventory: Inventory;
    account: Account;
    order?: PaidOrder;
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

/** Takes something out of the bag or the hand, by its id. Undefined if it is in neither. */
function takeOut(inventory: Inventory, id: number): { item: Item; left: Inventory } | undefined {
    const { held, ...rest } = inventory;
    if (held?.id === id) return { item: held, left: rest };
    const item = inventory.bag.find((one) => one.item.id === id)?.item;
    return (
        item && { item, left: { ...inventory, bag: rest.bag.filter((one) => one.item !== item) } }
    );
}

/** What someone paid for everything but this, which they no longer have. */
const forgetPaid = ({ paid }: Pick<Account, 'paid'>, { id }: Item): Account['paid'] =>
    Object.fromEntries(Object.entries(paid).filter(([bought]) => bought !== `${id}`));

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
        if (staysOnShelf(wanted))
            return {
                ...{ inventory, account: { ...account, scrap: scrap - wanted.price } },
                order: {
                    ...{ shop: action.shop, on: wanted.item, to: action.to },
                    isBet: wanted.from === 'bet',
                },
            };
        const left = shelf.filter((one) => one !== wanted);
        // Things in stacks are worth the same each, however many are left of what was bought.
        const isStack = content.items?.[wanted.item.kind]?.memento !== undefined;
        return {
            inventory: received,
            account: {
                ...{ ...account, scrap: scrap - wanted.price, shelves: putOnShelf(left) },
                paid: isStack ? account.paid : { ...account.paid, [wanted.item.id]: wanted.price },
            },
        };
    }
    const taken = takeOut(inventory, action.item);
    if (!taken) return 'gone';
    const { item: sold, left } = taken;
    const { price, isRefund } = getOffer(content, account, sold);
    const added: ShelfItem = {
        item: sold,
        ...findSoldSpot(content, shelf, sold),
        price,
        from: isRefund ? 'returned' : 'player',
    };
    return {
        inventory: left,
        account: {
            ...account,
            scrap: scrap + price,
            shelves: putOnShelf([...shelf, added]),
            paid: forgetPaid(account, sold),
        },
    };
}

/** Something worn that buys things, and what it gives for them. */
export interface Buyer {
    item: Item;
    buys: BuyerDef;
    isWorn: boolean;
}

/** Everything someone wears or has in their bag that they can sell things to, see `ItemDef.buys`. What is worn comes first. */
export const listBuyers = (content: Pick<Content, 'items'>, inventory: Inventory): Buyer[] => {
    const worn = getWornItems(inventory);
    return [...worn, ...inventory.bag.map(({ item }) => item)].flatMap((item) => {
        const { buys } = getItemDef(content, item.kind);
        return buys ? [{ item, buys, isWorn: worn.includes(item) }] : [];
    });
};

/**
 * What such an item pays for a thing: a share of its worth, and nothing for what no shop pays for either.
 * What was just bought is no exception, so there is never a refund.
 */
export function getBuyerOffer(
    content: Pick<Content, 'trade' | 'items'>,
    { share }: Pick<BuyerDef, 'share'>,
    item: Item,
): Offer {
    const worth = getSellingPrice(content, item);
    return { price: worth > 0 ? toScrap(worth * share) : 0, isRefund: false };
}

export type ItemSaleAction = Extract<ItemAction, { type: 'sellTo' }>;

/** What someone has after selling something to an item of theirs, and the buff that they get a stack of if they wear it. */
export interface ItemSale extends Fortune {
    gives?: BuffName;
}

/**
 * Both after something was sold to an item that buys things, or why it can't be. As in `trade`, the item goes and the scrap
 * comes in one step. The item is gone for good.
 */
export function sellToItem(
    content: Pick<Content, 'trade' | 'items'>,
    { inventory, account }: Fortune,
    { item: id, buyer: buyerId }: ItemSaleAction,
): ItemSale | TradeProblem {
    const buyer = listBuyers(content, inventory).find(({ item }) => item.id === buyerId);
    const taken = takeOut(inventory, id);
    if (!buyer || !taken || id === buyerId) return 'gone';
    const { price } = getBuyerOffer(content, buyer.buys, taken.item);
    return {
        inventory: taken.left,
        account: {
            ...account,
            scrap: account.scrap + price,
            paid: forgetPaid(account, taken.item),
        },
        ...(buyer.isWorn && { gives: buyer.buys.gives }),
    };
}

/** What selling something to an item of theirs would do for someone, wherever they are, or why it can't be done. */
export function planItemSale(
    content: Pick<Content, 'trade' | 'items'>,
    { accounts }: Pick<World, 'accounts'>,
    { inventory, health, account: owner }: Pick<Actor, 'inventory' | 'health' | 'account'>,
    action: ItemSaleAction,
): ItemSale | TradeProblem {
    const account = owner === undefined ? undefined : accounts?.[owner];
    if (!inventory || !account || health <= 0) return 'outOfReach';
    return sellToItem(content, { inventory, account }, action);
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
