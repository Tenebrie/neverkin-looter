import { describe, expect, it } from 'vitest';
import type { Content } from './content.ts';
import type { BagItem, Inventory } from './inventory.ts';
import { addToBag, BAG, changeInventory, changeLocker } from './inventory.ts';
import type { Item } from './items.ts';

const one = { shape: ['#'], icon: '', name: '' };
const memento = { weigh: () => 1, stack: 5, worth: 1, drop: 1 };
const content = {
    actors: {},
    skills: {},
    room: { width: 10, height: 10, obstacles: [] },
    items: {
        key: { ...one, wornOn: [], memento },
        coin: { ...one, wornOn: [], memento },
        cap: { ...one, wornOn: 'head' },
    },
} as unknown as Content;
const body = { slots: [], size: { width: 1, height: 1 } };

const make = (id: number, kind: string, count = 1): Item => ({
    ...{ id, kind },
    ...(count > 1 && { count }),
});
const at = (x: number, item: Item): BagItem => ({ x, y: 0, turns: 0, item });
const describeAll = (placed: readonly BagItem[] = []) =>
    placed.map(({ x, item: { kind, count = 1 } }) => `${kind} ${count} at ${x}`);

const bag = [at(0, make(1, 'coin', 2)), at(1, make(2, 'key', 4)), at(2, make(3, 'key', 4))];
const put = (held: Item, x: number): Inventory | undefined =>
    changeInventory(
        content,
        { body, level: 1 },
        { bag, worn: {}, held },
        {
            ...{ type: 'put', into: 'bag', spot: { x, y: 0, turns: 0 } },
        },
    );

describe('adding to the bag', () => {
    it('fills the stacks of its kind, and puts the rest in a free place', () => {
        const after = addToBag(content, { bag, worn: {} }, make(4, 'key', 3));
        expect(describeAll(after?.bag)).toEqual([
            ...['coin 2 at 0', 'key 5 at 1', 'key 5 at 2', 'key 1 at 3'],
        ]);
    });

    it('fits on a stack in a full bag, but only all of it', () => {
        const caps = Array.from({ length: BAG.width * BAG.height - 1 }, (_, index) => ({
            ...at((index + 1) % BAG.width, make(100 + index, 'cap')),
            y: Math.floor((index + 1) / BAG.width),
        }));
        const full = { bag: [at(0, make(1, 'key', 4)), ...caps], worn: {} };
        expect(addToBag(content, full, make(4, 'key'))?.bag[0]?.item.count).toBe(5);
        expect(addToBag(content, full, make(4, 'key', 2))).toBeUndefined();
        expect(addToBag(content, full, make(4, 'coin'))).toBeUndefined();
    });
});

describe('putting something on a stack by hand', () => {
    it('adds to its own kind, and keeps in hand what there is no room for', () => {
        const all = put(make(4, 'key'), 1);
        expect(describeAll(all?.bag)[1]).toBe('key 5 at 1');
        expect(all?.held).toBeUndefined();
        const some = put(make(4, 'key', 3), 1);
        expect(describeAll(some?.bag)[1]).toBe('key 5 at 1');
        expect(some?.held).toEqual(make(4, 'key', 2));
    });

    it('swaps with another kind', () => {
        const after = put(make(4, 'coin'), 1);
        expect(after?.held).toEqual(make(2, 'key', 4));
        expect(describeAll(after?.bag)).toContain('coin 1 at 1');
    });
});

it('stacks in the locker and back, without losing any', () => {
    const inventory = { bag: [at(0, make(1, 'key', 3))], worn: {} };
    const stored = changeLocker(
        content,
        { inventory, locker: [at(4, make(2, 'key', 4))] },
        { type: 'move', item: 1 },
    );
    expect(describeAll(stored?.locker)).toEqual(['key 5 at 4', 'key 2 at 0']);
    expect(stored?.inventory.bag).toEqual([]);
});
