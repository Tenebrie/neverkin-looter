import { expect, it } from 'vitest';
import type { Inventory } from '../sim/inventory.ts';
import { createNewItems } from './newItems.ts';

const itemOf = (id: number) => ({ id, kind: 'hat' });
const bagOf = (...ids: number[]) =>
    ids.map((id, x) => ({ item: itemOf(id), x, y: 0, turns: 0 as const }));
const carrying = (ids: number[], rest: Partial<Inventory> = {}): Inventory => ({
    worn: {},
    bag: bagOf(...ids),
    ...rest,
});

it('marks what comes into the bag until it is pointed at, but not what was there from the start', () => {
    const news = createNewItems();
    news.update(carrying([1, 2]));
    expect([1, 2].some(news.has)).toBe(false);
    news.update(carrying([1, 2, 3, 4]));
    expect([1, 2, 3, 4].filter(news.has)).toEqual([3, 4]);
    news.see(3);
    news.update(carrying([1, 2, 3, 4]));
    expect([1, 2, 3, 4].filter(news.has)).toEqual([4]);
});

it('knows what the player moved around themselves', () => {
    const news = createNewItems();
    news.update(carrying([1], { worn: { head: itemOf(2) }, held: itemOf(3) }));
    news.update(carrying([1, 2, 3]));
    expect([1, 2, 3].some(news.has)).toBe(false);
    // Out of the locker that is open.
    news.update(carrying([1, 2, 3]), [itemOf(4)]);
    news.update(carrying([1, 2, 3, 4]));
    expect(news.has(4)).toBe(false);
});

it('forgets what left the bag, and everything with another character', () => {
    const news = createNewItems();
    news.update(carrying([1]));
    news.update(carrying([1, 2]));
    news.update(carrying([1]));
    expect(news.has(2)).toBe(false);
    // Picked up again, it is new again.
    news.update(carrying([1, 2]));
    expect(news.has(2)).toBe(true);
    news.startOver();
    news.update(carrying([7, 8]));
    expect([2, 7, 8].some(news.has)).toBe(false);
});
