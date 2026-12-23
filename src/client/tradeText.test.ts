import { expect, it } from 'vitest';
import type { ShelfItem } from '../sim/trading.ts';
import { describeOffer, describePrice } from './tradeText.ts';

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
});
