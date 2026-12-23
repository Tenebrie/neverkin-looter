import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import type { ShelfItem } from '../sim/trading.ts';
import { describePrice, describeWorth } from './tradeText.ts';

const content: Content = {
    room: { width: 1, height: 1 },
    ...{ actors: {}, skills: {} },
    trade: { worth: { common: 10, magic: 20, rare: 30, legendary: 40 }, shops: {} },
};
const cap = { id: 1, kind: 'cap', level: 1 };
const offer: ShelfItem = { item: cap, x: 0, y: 0, turns: 0, price: 30, from: 'shop' };

it('says what something costs, and what is missing', () => {
    expect(describePrice(offer, 30)).toEqual({ text: 'Costs 30 scrap', isDeal: true });
    const text = 'Costs 30 scrap, and you have 29';
    expect(describePrice(offer, 29)).toEqual({ text, isDeal: false });
    expect(describePrice({ ...offer, from: 'player' }, 99).text).toBe('Buy back for 30 scrap');
});

it('says what something sells for, and that starting gear is worth nothing', () => {
    expect(describeWorth(content, cap)).toEqual({ text: 'Sells for 10 scrap', isDeal: true });
    const plain = { id: 1, kind: 'cap' };
    expect(describeWorth(content, plain)).toEqual({
        ...{ text: 'Worth nothing to a shop', isDeal: false },
    });
});
