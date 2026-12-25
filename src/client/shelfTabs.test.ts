import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import type { ShelfItem, ShopDef } from '../sim/trading.ts';
import { listShelfTabs } from './shelfTabs.ts';

const shape = Array.from({ length: 12 }, () => '############');
const content: Content = {
    room: { width: 10, height: 10 },
    actors: {},
    skills: {},
    items: { carpet: { icon: '', name: 'Carpet', wornOn: 'back', shape } },
};
const rarities = { common: 1, magic: 0, rare: 0, legendary: 0 };
const stall: ShopDef = {
    name: 'Stall',
    stock: { sells: () => true, count: 1, markup: 2, rarities },
};
const gambler: ShopDef = { name: 'Bets', bets: { rarities, unique: 0, markup: 2, names: {} } };
const bar: ShopDef = { name: 'Bar', stock: null };

/** Each covers a whole page. */
const put = (id: number, from: ShelfItem['from']): ShelfItem => ({
    ...{ item: { id, kind: 'carpet' }, x: 0, y: 0, turns: 0, price: 1, from },
});
const describeTabs = (def: ShopDef, ...shelf: ShelfItem[]) =>
    listShelfTabs(content, def, shelf).map(
        ({ label, items }) => `${label}: ${items.map(({ item }) => item.id).join(', ')}`,
    );

it('has the goods first, and then a tab for each page of what was sold', () => {
    const [goods, first, second] = [put(1, 'shop'), put(2, 'player'), put(3, 'returned')];
    expect(describeTabs(stall, goods)).toEqual(['Goods: 1']);
    expect(describeTabs(stall, goods, first, second)).toEqual(['Goods: 1', 'Sold: 2', '2: 3']);
    // Also once they are all bought.
    expect(describeTabs(stall, first)).toEqual(['Goods: ', 'Sold: 2']);
    expect(describeTabs(gambler, put(1, 'bet'), first)).toEqual(['Bets: 1', 'Sold: 2']);
});

it('has no tab for goods where a shop only buys, but always one to show', () => {
    expect(describeTabs(bar)).toEqual(['Sold: ']);
    expect(describeTabs(bar, put(1, 'player'), put(2, 'player'))).toEqual(['Sold: 1', '2: 2']);
});
