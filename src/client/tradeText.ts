import type { HandInProblem, Unlocked } from '../sim/collection.ts';
import type { Offer, ShelfItem, TradeProblem } from '../sim/trading.ts';

/** What an item's tooltip says about its price while a shop is open. */
export interface PriceText {
    /** What happens for that price, before it, such as `Sells for`. Nothing for what a shop asks. */
    action?: string;
    price: number;
    /** What it would be elsewhere, if that is more. */
    fullPrice?: number;
    /** Whether they can have it for that. */
    isDeal: boolean;
}

/** Tells one price from another. */
export const getPriceKey = ({ action = '', price, fullPrice, isDeal }: PriceText): string =>
    `${action} ${price} ${fullPrice} ${isDeal}`;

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
export const describeOffer = ({ price, isRefund, by }: Offer): PriceText => ({
    ...(by && by.fullPrice > price && { fullPrice: by.fullPrice }),
    ...{ action: by?.action ?? (isRefund ? 'Give back for' : 'Sells for'), price, isDeal: true },
});

/** What handing something in gives, if it can be. */
export function describeHandIn(plan: Unlocked | HandInProblem): PriceText | undefined {
    if (typeof plan === 'string') return undefined;
    const price = plan.rewards.reduce((sum, { amount }) => sum + amount, 0);
    return { action: 'Hand in for', price, isDeal: true };
}

const HAND_IN_PROBLEMS: Readonly<Record<HandInProblem, string | undefined>> = {
    known: 'It is in your collection already',
    notWanted: 'The tailor has no use for it',
    // It shows already.
    gone: undefined,
    outOfReach: undefined,
};

/** Why nothing was handed in, unless that shows anyway. */
export const describeHandInProblem = (problem: HandInProblem): string | undefined =>
    HAND_IN_PROBLEMS[problem];

const PROBLEMS: Readonly<Record<TradeProblem, string | undefined>> = {
    tooExpensive: 'Not enough scrap for it',
    noRoomInBag: 'No room for it in the bag',
    levelTooLow: 'Your level is too low to wear it',
    // It shows already.
    noPlace: undefined,
    gone: undefined,
    outOfReach: undefined,
};

/** Why nothing was bought or sold, unless that shows anyway. */
export const describeProblem = (problem: TradeProblem): string | undefined => PROBLEMS[problem];
