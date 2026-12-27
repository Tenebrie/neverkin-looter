import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Account } from './accounts.ts';
import { EMPTY_COLLECTION } from './collection.ts';
import type { Content } from './content.ts';
import type { Inventory } from './inventory.ts';
import { BAG } from './inventory.ts';
import type { Item } from './items.ts';
import { planItemAction } from './loot.ts';
import { createSimulation } from './simulation.ts';
import { getOffer, getBuyerOffer, sellToItem } from './trading.ts';
import { createWorld, spawnActor } from './world.ts';

const size = { width: 2, height: 2 };
const at = { x: 0, y: 0 };
const piece = { icon: '', wornOn: 'head', drop: 1 };
const still = { ...{ radius: 0.5, moveSpeed: 0, acceleration: 0 }, maxHealth: 10, skills: [] };
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: {
            ...{ ...still, team: 'players' },
            body: { slots: [{ name: 'head', label: 'Head', takes: 'head', at, size }], size },
        },
    },
    skills: {},
    buffs: { stocked: { maxStacks: 3 } },
    items: {
        cap: { ...piece, name: 'Cap', shape: ['#'] },
        row: { ...piece, name: 'Row', shape: ['############'] },
        // Pays a quarter.
        dealer: {
            ...{ ...piece, name: 'Dealer', shape: ['#'] },
            ...{ buys: { share: 0.25, gives: 'stocked' }, ownBuffs: ['stocked'] },
        },
        coin: {
            ...{ ...piece, name: 'Coin', shape: ['#'], wornOn: [] },
            memento: { stack: 20, worth: 4, drop: 1, sound: 'gain', picks: 'item', plan: () => [] },
        },
    },
    trade: { worth: { common: 10, magic: 20, rare: 100, legendary: 300 }, shops: {} },
};

const dealer: Item = { id: 1, kind: 'dealer', level: 1 };
const cap: Item = { id: 2, kind: 'cap', level: 1 };
const other: Item = { id: 3, kind: 'cap', level: 1 };
const carry = (...items: Item[]): Inventory => ({
    worn: { head: dealer },
    bag: items.map((item, y) => ({ item, x: 0, y, turns: 0 })),
});
const own = (scrap: number, paid: Account['paid'] = {}): Account => ({
    ...{ locker: [], scrap, shelves: {}, clothes: {}, paid },
    collection: EMPTY_COLLECTION,
});
const sell = (item: Item, buyer = dealer) =>
    ({ type: 'sellTo', item: item.id, buyer: buyer.id }) as const;

describe('something that buys things', () => {
    const { buys } = content.items?.dealer ?? {};
    if (!buys) throw new Error('No buyer');
    const priceOf = (item: Item) => getBuyerOffer(content, buys, item).price;

    it('pays its share of the worth in whole scrap, at least 1 for what is worth something', () => {
        expect(priceOf({ ...cap, level: 11 })).toBe(5);
        expect(priceOf(cap)).toBe(3);
        const worth = { common: 1, magic: 1, rare: 1, legendary: 1 };
        expect(getBuyerOffer({ ...content, trade: { worth, shops: {} } }, buys, cap).price).toBe(1);
        // Like a shop, for what someone starts with.
        expect(priceOf({ id: 9, kind: 'cap' })).toBe(0);
    });

    it('takes from the bag or the hand, and leaves everything else as it is', () => {
        const from = { inventory: carry(cap, other), account: own(5) };
        expect(sellToItem(content, from, sell(cap))).toEqual({
            inventory: { ...carry(other), bag: [{ item: other, x: 0, y: 1, turns: 0 }] },
            ...{ account: own(8), gives: 'stocked' },
        });
        const held = { inventory: { ...carry(other), held: cap }, account: own(5) };
        expect(sellToItem(content, held, sell(cap))).toEqual({
            ...{ inventory: carry(other), account: own(8), gives: 'stocked' },
        });
    });

    it('gives no refund for what was just bought, and forgets what it cost', () => {
        const account = own(0, { [cap.id]: 40, [other.id]: 30 });
        expect(getOffer(content, account, cap)).toEqual({ price: 40, isRefund: true });
        expect(sellToItem(content, { inventory: carry(cap), account }, sell(cap))).toMatchObject({
            account: own(3, { [other.id]: 30 }),
        });
    });

    it('takes a pile whole, as one sale', () => {
        const pile: Item = { id: 4, kind: 'coin', count: 10 };
        const sold = sellToItem(content, { inventory: carry(pile), account: own(0) }, sell(pile));
        expect(sold).toEqual({ inventory: carry(), account: own(10), gives: 'stocked' });
    });

    it('needs no room in the bag', () => {
        const rows = Array.from({ length: BAG.height }, (_, index): Item => ({
            id: 10 + index,
            kind: 'row',
            level: 1,
        }));
        const inventory = { ...carry(...rows), held: cap };
        expect(sellToItem(content, { inventory, account: own(0) }, sell(cap))).toMatchObject({
            ...{ inventory: carry(...rows), account: { scrap: 3 } },
        });
    });

    it('pays from inside the bag as well, but gives its buff only while it is worn', () => {
        const inventory = { ...carry(cap, dealer), worn: {} };
        const sold = sellToItem(content, { inventory, account: own(0) }, sell(cap));
        expect(sold).toMatchObject({ account: { scrap: 3 } });
        expect(sold).not.toHaveProperty('gives');
        expect(sellToItem(content, { inventory, account: own(0) }, sell(dealer))).toBe('gone');
    });

    it('has to be theirs, and buys neither itself nor what is missing', () => {
        const from = { inventory: carry(cap), account: own(0) };
        expect(sellToItem(content, from, sell(dealer))).toBe('gone');
        expect(sellToItem(content, from, sell(other))).toBe('gone');
        const without = { ...from, inventory: { ...carry(cap), worn: {} } };
        expect(sellToItem(content, without, sell(cap))).toBe('gone');
        // Something worn that buys nothing.
        const plain = { ...from, inventory: { ...carry(cap), worn: { head: other } } };
        expect(sellToItem(content, plain, sell(cap, other))).toBe('gone');
    });
});

describe('selling to it in the world', () => {
    const start = (inventory: Inventory) => {
        const world = createWorld(1);
        const simulation = createSimulation(content, world, strictHost);
        const hero = spawnActor(world, content, 'hero', at);
        hero.account = simulation.addAccount({ locker: [], scrap: 0, clothes: [] }).account;
        hero.inventory = inventory;
        const act = (item: ReturnType<typeof sell>) =>
            simulation.step(new Map([[hero.id, { move: at, aim: { x: 1, y: 0 }, item }]]));
        const has = () => ({
            scrap: world.accounts?.[hero.account ?? -1]?.scrap,
            stacks: hero.buffs.stocked?.stacks ?? 0,
            bag: hero.inventory?.bag.length,
        });
        return { world, hero, act, has };
    };

    it('works far from any shop, and only once for each thing', async () => {
        const { act, has } = start(carry(cap, other));
        await act(sell(cap));
        expect(has()).toEqual({ scrap: 3, stacks: 1, bag: 1 });
        await act(sell(cap));
        expect(has()).toEqual({ scrap: 3, stacks: 1, bag: 1 });
    });

    it('gives a stack for each sale, and at the limit still pays', async () => {
        const caps = Array.from({ length: 4 }, (_, index): Item => ({
            id: 20 + index,
            kind: 'cap',
            level: 1,
        }));
        const { act, has } = start(carry(...caps));
        const seen: unknown[] = [];
        for (const one of caps) {
            await act(sell(one));
            seen.push(has());
        }
        expect(seen).toEqual([
            { scrap: 3, stacks: 1, bag: 3 },
            { scrap: 6, stacks: 2, bag: 2 },
            { scrap: 9, stacks: 3, bag: 1 },
            { scrap: 12, stacks: 3, bag: 0 },
        ]);
    });

    it('does nothing for the dead', () => {
        const { world, hero } = start(carry(cap));
        expect(planItemAction(content, world, hero, sell(cap))).toMatchObject({ gives: 'stocked' });
        hero.health = 0;
        expect(planItemAction(content, world, hero, sell(cap))).toBeUndefined();
    });
});
