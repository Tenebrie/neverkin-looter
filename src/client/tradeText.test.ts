import { expect, it } from 'vitest';
import type { ShelfItem } from '../sim/trading.ts';
import type { Account } from '../sim/accounts.ts';
import { describeHandIn, describeOffer, describePrice } from './tradeText.ts';

const cap = { id: 1, kind: 'cap', level: 1 };
const offer: ShelfItem = { item: cap, x: 0, y: 0, turns: 0, price: 30, from: 'shop' };

it('says what something costs, and whether there is enough for it', () => {
    expect(describePrice(offer, 30)).toEqual({ price: 30, isDeal: true });
    expect(describePrice(offer, 29)).toEqual({ price: 30, isDeal: false });
    const back = { action: 'Buy back for', price: 30, isDeal: true };
    expect(describePrice({ ...offer, from: 'player' }, 99)).toEqual(back);
});

it('says what something sells for, and what is given back', () => {
    const sold = { action: 'Sells for', price: 0, isDeal: true };
    expect(describeOffer({ price: 0, isRefund: false })).toEqual(sold);
    const back = { action: 'Give back for', price: 40, isDeal: true };
    expect(describeOffer({ price: 40, isRefund: true })).toEqual(back);
    // Beside the full price, where it is only a share of it.
    const by = { action: 'Fences for', fullPrice: 10 };
    const fenced = { ...sold, action: 'Fences for' };
    const less = { price: 8, isRefund: false, by };
    expect(describeOffer(less)).toEqual({ ...fenced, price: 8, fullPrice: 10 });
    expect(describeOffer({ ...less, price: 10 })).toEqual({ ...fenced, price: 10 });
});

it('says what handing something in gives altogether, if it can be', () => {
    const account = {} as Account;
    const rewards = [6, 300].map((amount) => ({ type: 'scrap', amount }) as const);
    const text = { action: 'Hand in for', price: 306, isDeal: true };
    expect(describeHandIn({ account, rewards })).toEqual(text);
    expect(describeHandIn('known')).toBeUndefined();
});
