import type { Offer, ShelfItem, TradeProblem } from '../sim/trading.ts';

/** What an item's tooltip says about its price while a shop is open. */
export interface PriceText {
    text: string;
    /** Whether there is a deal to be made: it can be afforded, or is worth something. */
    isDeal: boolean;
}

/** What something on a shelf costs someone with so much scrap. */
export function describePrice({ price, from }: ShelfItem, scrap: number): PriceText {
    const text = from === 'player' ? `Buy back for ${price} scrap` : `Costs ${price} scrap`;
    return price > scrap
        ? { text: `${text}, and you have ${scrap}`, isDeal: false }
        : { text, isDeal: true };
}

/** From this price on, a tag only has room for the thousands. */
const ROUNDED_FROM = 10_000;

/** A price for its tag, which is as narrow as a cell. */
export const describeTag = (price: number): string =>
    price < ROUNDED_FROM ? `${price}` : `${Math.floor(price / 1000)}k`;

/** What someone would get for something of theirs. */
export function describeOffer({ price, isRefund }: Offer): PriceText {
    if (price === 0) return { text: 'Worth nothing to a shop', isDeal: false };
    const text = isRefund ? `Give back for ${price} scrap` : `Sells for ${price} scrap`;
    return { text, isDeal: true };
}

const PROBLEMS: Readonly<Record<TradeProblem, string | undefined>> = {
    worthless: 'Nobody pays for that, it’s worth nothing',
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
