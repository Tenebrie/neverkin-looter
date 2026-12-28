import { expect, it } from 'vitest';
import type { Account } from './accounts.ts';
import { EMPTY_COLLECTION } from './collection.ts';
import type { Content } from './content.ts';
import { EMPTY_INVENTORY } from './inventory.ts';
import type { Item, ItemDef } from './items.ts';
import { getGarments, getStyle, keepClothes, wouldLoveToWear } from './merchantClothes.ts';
import { restockShops } from './shopStock.ts';
import type { ShelfItem } from './trading.ts';
import { trade } from './trading.ts';
import { createWorld } from './world.ts';

const define = (wornOn: ItemDef['wornOn']): ItemDef => ({
    ...{ name: 'Any', icon: '', shape: ['#'], wornOn, drop: 1 },
    wornModel: { name: 'crown', color: 1 },
});
const PLACES = ['head', 'torso', 'waist', 'hands', 'legs', 'feet'];
/** Fixed content: plain and fancy clothes for every place, two shops, and a bar whose clothes help both. */
const content = {
    ...{ actors: {}, skills: {}, room: { width: 1, height: 1 } },
    items: {
        ...Object.fromEntries(PLACES.map((place) => [`plain-${place}`, define(place)])),
        ...Object.fromEntries(PLACES.map((place) => [`fancy-${place}`, define(place)])),
        unique: { ...define('head'), react: {} },
        saddle: define('back'),
        big: { ...define('back'), shape: Array.from({ length: 12 }, () => '#'.repeat(11)) },
    },
    rift: {
        ...{ generate: () => undefined as never, portal: 'portal' },
        levels: { highest: 100 },
    },
    trade: {
        worth: { common: 10, magic: 20, rare: 30, legendary: 40 },
        shops: {
            tailor: {
                name: 'Clothes',
                loves: (_def: ItemDef, kind: string) => kind.startsWith('fancy'),
                stock: {
                    ...{ sells: () => true, count: 2, markup: 3 },
                    rarities: { common: 1, magic: 0, rare: 0, legendary: 0 },
                    dressedUp: {
                        count: 6,
                        rarities: { common: 0, magic: 0, rare: 0, legendary: 1 },
                    },
                },
            },
            smith: { name: 'Tools', stock: null },
            bar: {
                name: 'Bar',
                loves: (_def: ItemDef, kind: string) => kind.startsWith('fancy'),
                stock: null,
            },
        },
        fashion: { favouriteBonus: 5, floor: { shop: 'bar', penalty: 5 } },
    },
} as unknown as Content;

let ids = 1;
const make = (kind: string, level?: number, affixes = 0): Item => ({
    ...{ id: ids++, kind },
    ...(level !== undefined && { level }),
    ...(affixes > 0 && {
        affixes: Array.from({ length: affixes }, () => ({ id: 'any', value: 1 })),
    }),
});
const put = (item: Item, from: ShelfItem['from'] = 'player', x = 0): ShelfItem => ({
    ...{ item, x, y: 0, turns: 0, price: 1, from },
});
const createAccount = (now: Partial<Account> = {}): Account => ({
    ...{ locker: [], scrap: 0, shelves: {}, clothes: {}, paid: {} },
    ...{ collection: EMPTY_COLLECTION, ...now },
});
const listWorn = (account: Account, shop = 'tailor') =>
    getGarments(content, account, shop).map(({ item }) => item);
const dressIn = (what: string, level: number) =>
    PLACES.map((place) => make(`${what}-${place}`, level));

it('wears the highest level for each place, and what they love before anything else', () => {
    const [plain, fancy, better] = [
        make('plain-head', 14),
        make('fancy-head', 1),
        make('fancy-head', 2),
    ];
    const sell = (...items: Item[]) =>
        createAccount({ shelves: { tailor: items.map((item) => put(item)) } });
    expect(listWorn(sell(plain, fancy))).toEqual([fancy]);
    expect(listWorn(sell(fancy, better))).toEqual([better]);
    // Starting gear does nothing for them, however much they love it.
    expect(listWorn(sell(make('fancy-head'), plain))).toEqual([plain]);
    // Nobody else cares for fancy things.
    const elsewhere = createAccount({ shelves: { smith: [put(plain), put(fancy)] } });
    expect(listWorn(elsewhere, 'smith')).toEqual([plain]);
    // Of two that count the same, the rarer one, and else the one they had.
    const [common, rare, second] = [
        make('plain-legs', 3),
        make('plain-legs', 3, 3),
        make('plain-legs', 3),
    ];
    expect(listWorn(sell(common, rare))).toEqual([rare]);
    expect(listWorn(sell(common, second))).toEqual([common]);
    const unique = make('unique', 3, 1);
    expect(listWorn(sell(rare, make('plain-head', 3, 4), unique))).toEqual([rare, unique]);
});

it('would love to wear only what they love, and only what is better than what they have on', () => {
    const wouldLove = (item: Item, on: Item[] = [], shop = 'tailor') => {
        const account = createAccount({ clothes: { [shop]: on } });
        return wouldLoveToWear(content, account, shop, item);
    };
    const fancy = make('fancy-head', 3);
    expect(wouldLove(fancy)).toBe(true);
    expect(wouldLove(fancy, [make('plain-head', 50)])).toBe(true);
    expect(wouldLove(fancy, [make('fancy-head', 2)])).toBe(true);
    expect(wouldLove(fancy, [make('fancy-head', 3)])).toBe(false);
    expect(wouldLove(fancy, [], 'smith')).toBe(false);
    expect(wouldLove(make('plain-head', 50))).toBe(false);
    expect(wouldLove(make('fancy-head'))).toBe(false);
});

it('never runs a worse shop for anything that is sold to it', () => {
    const world = { completedRiftLevel: 9 };
    const clothes = { tailor: dressIn('fancy', 1), bar: dressIn('plain', 1) };
    const shelves = Object.fromEntries(
        ['tailor', 'bar'].map((shop) => [
            shop,
            dressIn('plain', 50).map((item, x) => put(item, 'player', x)),
        ]),
    );
    const after = keepClothes(content, createAccount({ clothes, shelves }));
    expect(after['tailor']).toEqual(clothes.tailor);
    // What the bar doesn't love, it wears like anyone else.
    expect(after['bar']).toEqual(shelves['bar']?.map(({ item }) => item));
    expect(getStyle(content, world, after, 'tailor')).toBe(
        getStyle(content, world, clothes, 'tailor'),
    );
});

it('never wears its own stock, nor what was only bought and given back', () => {
    const shelf = (['shop', 'bet', 'returned'] as const).map((from) =>
        put(make('fancy-head', 9), from),
    );
    expect(listWorn(createAccount({ shelves: { tailor: shelf } }))).toEqual([]);

    const cap = make('plain-head', 1);
    const body = { slots: [], size: { width: 1, height: 1 } } as never;
    const start = {
        inventory: EMPTY_INVENTORY,
        account: createAccount({
            scrap: 100,
            shelves: { tailor: [{ ...put(cap, 'shop'), price: 50 }] },
        }),
    };
    const bought = trade(content, { body, level: 1 }, start, {
        ...{ type: 'buy', item: cap.id, shop: 'tailor', to: 'bag' },
    });
    if (typeof bought === 'string') throw new Error(bought);
    const returned = trade(content, { body, level: 1 }, bought, {
        type: 'sell',
        item: cap.id,
        shop: 'tailor',
    });
    if (typeof returned === 'string') throw new Error(returned);
    expect(returned.account.scrap).toBe(100);
    expect(returned.account.shelves.tailor).toMatchObject([{ from: 'returned', price: 50 }]);
    expect(listWorn(returned.account)).toEqual([]);
});

it('keeps what it wears once that can’t be bought back, and gets it back off while it can', () => {
    const [old, hat, belt] = [make('plain-head', 2), make('plain-head', 5), make('plain-waist', 1)];
    const account = createAccount({
        clothes: { tailor: [old] },
        shelves: { tailor: [put(hat), put(belt, 'player', 1)] },
    });
    expect(listWorn(account)).toEqual([hat, belt]);
    // Bought back, so the one before is on again.
    expect(listWorn({ ...account, shelves: { tailor: [put(belt)] } })).toEqual([old, belt]);

    const world = { ...createWorld(1), accounts: { 7: account } };
    restockShops(content, world);
    expect(world.accounts[7].clothes).toEqual({ tailor: [hat, belt] });
    expect(world.accounts[7].shelves['tailor']?.map(({ item }) => item)).not.toContain(hat);
    // Once more changes nothing.
    expect(keepClothes(content, world.accounts[7])).toEqual({ tailor: [hat, belt] });
});

it('gets to keep something that was sold long before the shelf was full', () => {
    const [hat, cap] = [make('plain-head', 5), make('plain-feet', 1)];
    const sold = Array.from({ length: 144 }, (_, cell) => ({
        ...put(cell === 0 ? hat : make('saddle', 1)),
        ...{ x: cell % 12, y: Math.floor(cell / 12) },
    }));
    const after = trade(
        content,
        { body: { slots: [], size: { width: 1, height: 1 } }, level: 1 },
        {
            inventory: { worn: {}, bag: [], held: cap },
            account: createAccount({ shelves: { tailor: sold } }),
        },
        { type: 'sell', item: cap.id, shop: 'tailor' },
    );
    if (typeof after === 'string') throw new Error(after);
    expect(after.account.clothes).toEqual({});
    expect(listWorn(after.account)).toEqual([hat, cap]);
    const world = { ...createWorld(1), accounts: { 7: after.account } };
    restockShops(content, world);
    expect(world.accounts[7].clothes).toEqual({ tailor: [hat, cap] });
});

it('has a style that goes by levels, by what they love and by the bar, and that goes out of fashion', () => {
    const world = (level: number) => ({ completedRiftLevel: level - 1 });
    const style = (clothes: Account['clothes'], shop = 'tailor', level = 10) =>
        getStyle(content, world(level), clothes, shop);
    expect(style({})).toBe(0);
    expect(style({ tailor: dressIn('fancy', 10) })).toBe(1);
    expect(style({ tailor: dressIn('fancy', 10).slice(0, 3) })).toBeCloseTo(7.5 / 15);
    // Anything else is only for show.
    expect(style({ tailor: dressIn('plain', 50) })).toBe(0);
    const mixed = [...dressIn('fancy', 10).slice(0, 3), ...dressIn('plain', 50).slice(3)];
    expect(style({ tailor: mixed })).toBeCloseTo(7.5 / 15);
    expect(style({ tailor: dressIn('fancy', 4) })).toBeCloseTo(9 / 15);
    // Items end at level 10, and nobody can do better than that.
    expect(style({ tailor: dressIn('fancy', 10) }, 'tailor', 25)).toBe(1);
    // Starting gear has no level.
    expect(style({ tailor: PLACES.map((place) => make(`fancy-${place}`)) })).toBe(0);
    expect(style({ tailor: dressIn('fancy', 50) })).toBe(1);
    // The bar is a floor for everyone, and never adds to what they wear.
    const bar = dressIn('fancy', 5);
    expect(style({ bar })).toBeCloseTo(5 / 15);
    expect(style({ bar }, 'smith')).toBeCloseTo(5 / 15);
    expect(style({ bar, tailor: dressIn('fancy', 5) })).toBeCloseTo(10 / 15);
    expect(style({ bar: dressIn('fancy', 3).slice(0, 3) })).toBe(0);
    expect(style({ bar: dressIn('plain', 50) })).toBe(0);
});

it('has more and better things on the shelf with a shopkeeper in what they love', () => {
    const shelve = (clothes: Account['clothes']) => {
        const world = { ...createWorld(1), accounts: { 7: createAccount({ clothes }) } };
        restockShops(content, world);
        return world.accounts[7].shelves['tailor'] ?? [];
    };
    expect(shelve({})).toHaveLength(2);
    expect(shelve({ tailor: dressIn('fancy', 1) })).toHaveLength(6);
    expect(shelve({ tailor: dressIn('plain', 50) })).toHaveLength(2);
    expect(shelve({ bar: dressIn('fancy', 3) })).toHaveLength(4);
});

it('has no better style for what could still be bought back, however good', () => {
    const lent = dressIn('fancy', 10).map((item, x) => put(item, 'player', x));
    const account = createAccount({ shelves: { tailor: lent } });
    expect(listWorn(account)).toHaveLength(6);
    expect(getStyle(content, { completedRiftLevel: 9 }, account.clothes, 'tailor')).toBe(0);
    const kept = keepClothes(content, account);
    expect(getStyle(content, { completedRiftLevel: 9 }, kept, 'tailor')).toBe(1);
});
