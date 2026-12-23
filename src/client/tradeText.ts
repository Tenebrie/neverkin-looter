import type { Offer, ShelfItem, TradeProblem } from '../sim/trading.ts';

/** What an item's tooltip says about its price while a shop is open. */
export interface PriceText {
    /** What happens for that price, before it, such as `Sells for`. Nothing for what a shop asks. */
    action?: string;
    price: number;
    /** Whether they can have it for that. */
    isDeal: boolean;
}

/** Tells one price from another. */
export const getPriceKey = ({ action = '', price, isDeal }: PriceText): string =>
    `${action} ${price} ${isDeal}`;

/** What something on a shelf costs someone with so much scrap. */
export const describePrice = ({ price, from }: ShelfItem, scrap: number): PriceText => ({
    ...((from === 'player' || from === 'returned') && { action: 'Buy back for' }),
    ...{ price, isDeal: price <= scrap },
});

/** From this price on, a tag only has room for the thousands. */
const ROUNDED_FROM = 10_000;

/** A price for its tag, which is as narrow as a cell. */
export const describeTag = (price: number): string =>
    price < ROUNDED_FROM ? `${price}` : `${Math.floor(price / 1000)}k`;

/** What someone would get for something of theirs. */
export const describeOffer = ({ price, isRefund }: Offer): PriceText => ({
    ...{ action: isRefund ? 'Give back for' : 'Sells for', price, isDeal: true },
});

const PROBLEMS: Readonly<Record<TradeProblem, string | undefined>> = {
    tooExpensive: 'Not enough scrap for it',
    noRoomInBag: 'No room for it in the bag',
    noRoomOnShelf: 'No room for it on the shelf',
    // It shows already.
    noPlace: undefined,
    gone: undefined,
    outOfReach: undefined,
};

/** Why nothing was bought or sold, unless that shows anyway. */
export const describeProblem = (problem: TradeProblem): string | undefined => PROBLEMS[problem];
