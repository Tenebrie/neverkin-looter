import { expect, it } from 'vitest';
import type { ShelfItem } from '../sim/trading.ts';
import { describeOffer, describePrice } from './tradeText.ts';

const cap = { id: 1, kind: 'cap', level: 1 };
const offer: ShelfItem = { item: cap, x: 0, y: 0, turns: 0, price: 30, from: 'shop' };

it('says what something costs, and what is missing', () => {
    expect(describePrice(offer, 30)).toEqual({ text: 'Costs 30 scrap', isDeal: true });
    const text = 'Costs 30 scrap, and you have 29';
    expect(describePrice(offer, 29)).toEqual({ text, isDeal: false });
    expect(describePrice({ ...offer, from: 'player' }, 99).text).toBe('Buy back for 30 scrap');
});

it('says what something sells for, what is given back, and what is worth nothing', () => {
    const text = 'Sells for 10 scrap';
    expect(describeOffer({ price: 10, isRefund: false })).toEqual({ text, isDeal: true });
    expect(describeOffer({ price: 40, isRefund: true }).text).toBe('Give back for 40 scrap');
    expect(describeOffer({ price: 0, isRefund: false })).toEqual({
        ...{ text: 'Worth nothing to a shop', isDeal: false },
    });
});
