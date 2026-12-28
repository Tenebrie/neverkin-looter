import { describe, expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Account } from './accounts.ts';
import { EMPTY_COLLECTION } from './collection.ts';
import type { Content } from './content.ts';
import type { ByHand, Inventory } from './inventory.ts';
import { BAG, dress, EMPTY_INVENTORY, STORAGES } from './inventory.ts';
import type { BodyDef, Item } from './items.ts';
import { planItemAction } from './loot.ts';
import { restockShops, rollShelves } from './shopStock.ts';
import { createSimulation } from './simulation.ts';
import type { Fortune, ShelfItem, TradeAction } from './trading.ts';
import { getBuyingPrice, getOffer, getSellingPrice, planTrade, trade } from './trading.ts';
import type { Actor, World } from './world.ts';
import { createWorld, populateRoom, spawnActor } from './world.ts';

const head = { name: 'head', label: 'Head', takes: 'head', at: { x: 0, y: 0 } };
const size = { width: 2, height: 2 };
const stats = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, skills: [] };
const piece = { icon: '', wornOn: 'head', drop: 1 };
const affix = {
    kind: 'prefix',
    rollsOn: { head: 'any' },
    tiers: [{ level: 1, min: 1, max: 9 }],
} as const;
const talk = { name: 'Someone', greeting: 'Yes?' };
const tradeTable = {
    worth: { base: 10, affix: { worst: 2, average: 3, best: 4 }, unique: 5 },
    shops: {
        hatter: {
            name: 'Hats',
            stock: {
                sells: ({ name }) => name !== 'Row',
                count: 6,
                rarities: { common: 1, magic: 1, rare: 0, legendary: 0 },
                markup: 3,
            },
        },
        ragman: { name: 'Rags', stock: null },
    },
} satisfies Content['trade'];
const body: BodyDef = { slots: [{ ...head, size }], size };
const content: Content = {
    room: {
        ...{ width: 40, height: 40 },
        entities: [
            { kind: 'hatter', position: { x: 0, y: -3 } },
            { kind: 'ragman', position: { x: 0, y: 15 } },
        ],
    },
    actors: {
        hero: {
            ...{ ...stats, team: 'players', respawnTime: 1, wears: ['cap'] },
            body,
        },
        boss: { ...stats, team: 'monsters' },
    },
    items: {
        cap: { ...piece, name: 'Cap', shape: ['##'] },
        hood: { ...piece, name: 'Hood', shape: ['#', '#'] },
        crown: { ...piece, name: 'Crown', shape: ['#'], react: {} },
        relic: { ...piece, name: 'Relic', shape: ['#'], drop: 0 },
        row: { ...piece, name: 'Row', shape: ['############'] },
    },
    affixes: { sturdy: { ...affix, name: 'Sturdy', family: 'a' } },
    skills: {},
    entities: {
        gate: { reach: 1 },
        hatter: {
            reach: 5,
            interact: { ...talk, offers: [{ label: 'Hats?', opens: 'shop', shop: 'hatter' }] },
        },
        ragman: {
            reach: 5,
            interact: { ...talk, offers: [{ label: 'Rags?', opens: 'shop', shop: 'ragman' }] },
        },
    },
    trade: tradeTable,
    rift: {
        portal: { kind: 'gate', position: { x: 8, y: 0 } },
        ...{ arrival: { x: 8, y: 4 }, exit: 'gate', closeDelay: 1, levels: { highest: 3 } },
        generate: () => ({
            dungeon: {
                ...{ origin: { x: 1000, y: 1000 }, cell: 4, rows: ['####', '#..#', '####'] },
                entrance: { x: 1006, y: 1006 },
            },
            ...{ props: [], monsters: [] },
            boss: { kind: 'boss', position: { x: 1010, y: 1006 } },
        }),
    },
};

let nextId = 100;
const make = (kind: string, level?: number, affixes = 0): Item => ({
    ...{ id: nextId++, kind },
    ...(level !== undefined && { level }),
    ...(affixes > 0 && {
        affixes: Array.from({ length: affixes }, () => ({ id: 'sturdy', value: 1 })),
    }),
});
const at = (x: number, y: number) => ({ x, y, turns: 0 }) as const;
const carry = (...items: Item[]): Inventory => ({
    worn: {},
    bag: items.map((item, y) => ({ item, ...at(0, y) })),
});
const offer = (item: Item, price: number, from: ShelfItem['from'] = 'shop'): ShelfItem => ({
    ...{ item, ...at(0, 0), price, from },
});
const own = (scrap: number, ...hatter: ShelfItem[]): Account => ({
    ...{ locker: [], scrap, shelves: { hatter, ragman: [] }, clothes: {}, paid: {} },
    collection: EMPTY_COLLECTION,
});
const shop = 'hatter';

describe('prices', () => {
    it('go by affixes, and double every ten levels', () => {
        expect(getSellingPrice(content, make('cap', 1))).toBe(10);
        expect(getSellingPrice(content, make('cap', 1, 2))).toBe(40);
        expect(getSellingPrice(content, make('cap', 11, 2))).toBe(80);
        expect(getSellingPrice(content, make('cap', 1, 5))).toBe(320);
        const { stock } = tradeTable.shops.hatter;
        expect(getBuyingPrice(content, stock, make('cap', 11, 2))).toBe(240);
    });

    it('are whole, and at least 1 for what is worth something', () => {
        const poor = { trade: { ...tradeTable, worth: { ...tradeTable.worth, base: 0.1 } } };
        expect(getSellingPrice(poor, make('cap', 1))).toBe(1);
        expect(getSellingPrice(content, make('cap', 2))).toBe(11);
    });

    it('are nothing for what someone starts with', () => {
        const { worn } = dress(content, body, EMPTY_INVENTORY, ['cap'], () => nextId++);
        const [cap] = Object.values(worn);
        expect(cap && getSellingPrice(content, cap)).toBe(0);
    });
});

describe('a trade', () => {
    it('sells from the bag, and buys it back for as much', () => {
        const [cap, hood] = [make('cap', 1, 1), make('hood', 1)];
        const before = { inventory: carry(cap, hood), account: own(5) };
        const sold = trade(content, { body, level: 1 }, before, {
            type: 'sell',
            item: cap.id,
            shop,
        });
        expect(sold).toEqual({
            inventory: { worn: {}, bag: [{ item: hood, ...at(0, 1) }] },
            account: own(25, offer(cap, 20, 'player')),
        });
        if (typeof sold === 'string') throw new Error(sold);
        const back = trade(content, { body, level: 1 }, sold, {
            type: 'buy',
            item: cap.id,
            shop,
            to: 'bag',
        });
        expect(back).toMatchObject({ account: own(5) });
        if (typeof back === 'string') throw new Error(back);
        expect(back.inventory.bag.map(({ item }) => item).sort((a, b) => a.id - b.id)).toEqual([
            cap,
            hood,
        ]);
        // It isn't on the shelf of anyone else.
        const elsewhere = { type: 'buy', item: cap.id, shop: 'ragman', to: 'bag' } as const;
        expect(trade(content, { body, level: 1 }, sold, elsewhere)).toBe('gone');
    });

    it('sells what is held, and leaves the bag as it is', () => {
        const [cap, hood] = [make('cap', 1), make('hood', 1)];
        const inventory = { ...carry(hood), held: cap };
        const sold = trade(
            content,
            { body, level: 1 },
            { inventory, account: own(0) },
            {
                ...{ type: 'sell', item: cap.id, shop },
            },
        );
        expect(sold).toEqual({
            inventory: carry(hood),
            account: own(10, offer(cap, 10, 'player')),
        });
    });

    it('buys for the price on the tag, to the last scrap', () => {
        const cap = make('cap', 1);
        const buy = { type: 'buy', item: cap.id, shop, to: 'bag' } as const;
        const account = own(30, offer(cap, 30));
        expect(
            trade(content, { body, level: 1 }, { inventory: EMPTY_INVENTORY, account }, buy),
        ).toEqual({
            inventory: carry(cap),
            account: { ...own(0), paid: { [cap.id]: 30 } },
        });
        const poorer = { inventory: EMPTY_INVENTORY, account: { ...account, scrap: 29 } };
        expect(trade(content, { body, level: 1 }, poorer, buy)).toBe('tooExpensive');
    });

    it('says so when the player is of too low a level to wear it at once, and still sells it into the bag', () => {
        const { cap: def } = content.items ?? {};
        if (!def) throw new Error('No cap');
        const levelled = { ...content, items: { cap: { ...def, dropLevels: { from: 6 } } } };
        const cap = make('cap', 1);
        const fortune = { inventory: EMPTY_INVENTORY, account: own(30, offer(cap, 30)) };
        const buy = { type: 'buy', item: cap.id, shop } as const;
        const wearing = { ...buy, to: { type: 'wear', slot: head.name } } as const;
        expect(trade(levelled, { body, level: 3 }, fortune, wearing)).toBe('levelTooLow');
        expect(trade(levelled, { body, level: 3 }, fortune, { ...buy, to: 'bag' })).toMatchObject({
            inventory: carry(cap),
        });
        expect(trade(levelled, { body, level: 4 }, fortune, wearing)).toMatchObject({
            inventory: { worn: { [head.name]: cap } },
        });
    });

    it('buys nothing with a full bag, even if the hand is free', () => {
        const cap = make('cap', 1);
        const inventory = carry(...Array.from({ length: BAG.height }, () => make('row', 1)));
        const account = own(100, offer(cap, 30));
        const buy = { type: 'buy', item: cap.id, shop, to: 'bag' } as const;
        expect(trade(content, { body, level: 1 }, { inventory, account }, buy)).toBe('noRoomInBag');
    });

    it('buys by hand to where it is put or worn, and what was in the way is in hand then', () => {
        const [cap, hood, worn] = [make('cap', 1), make('hood', 1), make('crown', 1)];
        const inventory = { ...carry(hood), worn: { head: worn } };
        const account = own(30, offer(cap, 30));
        const buy = (to: ByHand, has: Inventory = inventory, scrap = 30) =>
            trade(
                content,
                { body, level: 1 },
                { inventory: has, account: { ...account, scrap } },
                { type: 'buy', item: cap.id, shop, to },
            );
        const paidUp = { ...own(0), paid: { [cap.id]: 30 } };
        const put = (x: number, y: number) =>
            ({ type: 'put', into: 'bag', spot: at(x, y) }) as const;
        const wear = { type: 'wear', slot: 'head' } as const;
        expect(buy(put(5, 3))).toEqual({
            inventory: { ...inventory, bag: [...inventory.bag, { item: cap, ...at(5, 3) }] },
            account: paidUp,
        });
        expect(buy(put(0, 0))).toEqual({
            inventory: { ...inventory, bag: [{ item: cap, ...at(0, 0) }], held: hood },
            account: paidUp,
        });
        expect(buy(wear)).toEqual({
            inventory: { ...inventory, worn: { head: cap }, held: worn },
            account: paidUp,
        });
        // Without enough scrap, with a full hand, or where it can't go, nothing changes hands.
        expect(buy(wear, inventory, 29)).toBe('tooExpensive');
        expect(buy(wear, { ...inventory, held: make('cap', 1) })).toBe('noPlace');
        expect(buy(put(BAG.width - 1, 0))).toBe('noPlace');
        expect(buy({ type: 'wear', slot: 'constructor' })).toBe('noPlace');
        expect(buy({ ...put(0, 0), into: 'locker' })).toBe('noPlace');
    });

    it('is undone for as much as it was, at any shop', () => {
        const [cap, hood] = [make('cap', 1), make('hood', 1)];
        const start = { inventory: EMPTY_INVENTORY, account: own(30, offer(cap, 30)) };
        const go = (from: Fortune, action: TradeAction): Fortune => {
            const after = trade(content, { body, level: 1 }, from, action);
            if (typeof after === 'string') throw new Error(after);
            return after;
        };
        const buy = { type: 'buy', item: cap.id, shop, to: 'bag' } as const;
        const sell = { type: 'sell', item: cap.id, shop } as const;
        const bought = go(start, buy);
        expect(getOffer(content, bought.account, cap)).toEqual({ price: 30, isRefund: true });
        expect(getOffer(content, bought.account, hood)).toEqual({ price: 10, isRefund: false });
        const back = go(bought, sell);
        expect(back).toEqual({ ...start, account: own(30, offer(cap, 30, 'returned')) });
        // However often, nothing is gained or lost.
        expect(go(go(back, buy), sell)).toEqual(back);
        expect(go(bought, { ...sell, shop: 'ragman' }).account.scrap).toBe(30);
        // Someone else who gets it only gets what it is worth.
        const friend = { inventory: bought.inventory, account: own(0) };
        expect(go(friend, sell).account.scrap).toBe(10);
    });

    it('takes starting gear for nothing, but not what is worn or not there', () => {
        const [plain, worn] = [make('cap'), make('hood', 1)];
        const inventory = { ...carry(plain), worn: { head: worn } };
        const sell = (item: number) =>
            trade(
                content,
                { body, level: 1 },
                { inventory, account: own(0) },
                { type: 'sell', item, shop },
            );
        expect(sell(plain.id)).toMatchObject({
            account: own(0, offer(plain, 0, 'player')),
        });
        expect(sell(worn.id)).toBe('gone');
        expect(sell(-1)).toBe('gone');
    });

    it('never pushes anything off the shelf, however much is sold', () => {
        const row = (y: number, from: ShelfItem['from']) => ({
            ...offer(make('row', 1), 10, from),
            ...at(0, y),
        });
        const stock = Array.from({ length: STORAGES.shelf.height }, (_, y) => row(y, 'shop'));
        let now: Fortune = { inventory: EMPTY_INVENTORY, account: own(0, ...stock) };
        const sold: Item[] = [];
        for (let count = 0; count < 2 * STORAGES.shelf.height + 1; count++) {
            const item = make('row', 1);
            sold.push(item);
            const fortune = { ...now, inventory: carry(item) };
            const after = trade(content, { body, level: 1 }, fortune, {
                type: 'sell',
                item: item.id,
                shop,
            });
            if (typeof after === 'string') throw new Error(after);
            now = after;
        }
        const shelf = now.account.shelves[shop] ?? [];
        expect(shelf.map(({ item }) => item)).toEqual([...stock.map(({ item }) => item), ...sold]);
        expect(now.account.scrap).toBe(10 * sold.length);
        // The first can still be bought back.
        const [first] = sold;
        const buy = { type: 'buy', item: first?.id ?? -1, shop, to: 'bag' } as const;
        expect(trade(content, { body, level: 1 }, now, buy)).toMatchObject({
            inventory: { bag: [{ item: first }] },
        });
    });
});

/** Someone next to the hatter, with so much scrap. */
function visit(scrap = 0) {
    const world = createWorld(3);
    populateRoom(world, content);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    hero.account = simulation.addAccount({ locker: [], scrap, clothes: [] }).account;
    return { world, simulation, hero };
}
const getAccount = (world: World, { account = -1 }: Actor) => {
    const has = world.accounts?.[account];
    if (!has) throw new Error('No account');
    return has;
};

it('needs someone alive next to whoever has that shop', () => {
    const { world, hero } = visit();
    const cap = make('cap', 1);
    hero.inventory = carry(cap);
    const sell = { type: 'sell', item: cap.id, shop } as const;
    const plan = () => planTrade(content, world, hero, sell);
    expect(plan()).toMatchObject({ account: { scrap: 10 } });
    expect(planItemAction(content, world, hero, sell)).toMatchObject({ account: { scrap: 10 } });
    // At someone else's.
    hero.position = { x: 0, y: 14 };
    expect(plan()).toBe('outOfReach');
    expect(planItemAction(content, world, hero, sell)).toBeUndefined();
    hero.position = { x: 0, y: 0 };
    hero.health = 0;
    expect(planItemAction(content, world, hero, sell)).toBeUndefined();
    hero.health = 1;
    expect(planTrade(content, world, hero, { ...sell, shop: 'nobody' })).toBe('outOfReach');
});

it('can be undone until one leaves town, also once the shops have changed', async () => {
    const { world, simulation, hero } = visit();
    const cap = make('cap', 1);
    hero.inventory = carry(cap);
    world.accounts = {
        ...world.accounts,
        [hero.account ?? -1]: { ...getAccount(world, hero), paid: { [cap.id]: 30 } },
    };
    const getPrice = () => getOffer(content, getAccount(world, hero), cap).price;
    restockShops(content, world);
    expect(getPrice()).toBe(30);
    const { interventions } = simulation;
    interventions.send(hero, { x: 3, y: 3 });
    expect(getPrice()).toBe(30);
    interventions.openRift(hero, 1);
    expect(getPrice()).toBe(10);
    await simulation.step(new Map());
    expect(getPrice()).toBe(10);
});

describe('the stock', () => {
    it('is what a shop deals in and what drops, but never a unique', () => {
        const world = createWorld(1);
        world.completedRiftLevel = 1;
        const seen = new Set<string>();
        for (let time = 0; time < 200; time++) {
            const { hatter = [], ragman } = rollShelves(content, world, {});
            expect(ragman).toEqual([]);
            expect(hatter).toHaveLength(6);
            for (const { item, price, from } of hatter) {
                seen.add(item.kind);
                expect(item.level).toBe(2);
                expect(from).toBe('shop');
                expect(price).toBeGreaterThan(getSellingPrice(content, item));
            }
        }
        expect([...seen].sort()).toEqual(['cap', 'hood']);
    });

    it('changes for everyone once a boss is dead, not when a rift opens', async () => {
        const { world, simulation, hero } = visit(50);
        const friend = spawnActor(world, content, 'hero', { x: 1, y: 0 });
        friend.account = simulation.addAccount({ locker: [], scrap: 7, clothes: [] }).account;
        const cap = make('cap', 1);
        hero.inventory = carry(cap);
        await simulation.step(
            new Map([
                [
                    hero.id,
                    {
                        ...{ move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } },
                        item: { type: 'sell', item: cap.id, shop },
                    },
                ],
            ]),
        );
        const [mine, theirs] = [getAccount(world, hero), getAccount(world, friend)];
        expect(mine.scrap).toBe(60);
        expect(mine.shelves[shop]).toHaveLength(7);
        expect(mine.shelves[shop]).not.toEqual(theirs.shelves[shop]);
        for (let time = 0; time < 3; time++) {
            simulation.interventions.openRift(hero, 1);
            await simulation.step(new Map());
        }
        expect(getAccount(world, hero)).toBe(mine);

        const boss = world.actors.find(({ kind }) => kind === 'boss');
        if (!boss) throw new Error('No boss');
        boss.health = 0;
        await simulation.step(new Map());
        const [now, theirsNow] = [getAccount(world, hero), getAccount(world, friend)];
        expect(now.scrap).toBe(60);
        expect(now.shelves[shop]).toHaveLength(6);
        // As the next level is open now.
        expect(now.shelves[shop]?.map(({ item }) => item.level)).toEqual(Array(6).fill(2));
        const listIds = (account: Account) => account.shelves[shop]?.map(({ item }) => item.id);
        expect(listIds(now)).not.toContain(cap.id);
        expect(listIds(theirsNow)).not.toEqual(listIds(theirs));
        // Once, however long the rift stays open.
        await simulation.step(new Map());
        expect(getAccount(world, hero)).toBe(now);
    });

    it('matches the highest open rift when that is set from outside, up or down', () => {
        const { world, simulation, hero } = visit();
        const levels = () => getAccount(world, hero).shelves[shop]?.map(({ item }) => item.level);
        for (const level of [3, 1]) {
            expect(simulation.interventions.unlockRifts(level)).toBe(level);
            expect(levels()).toEqual(Array(6).fill(level));
        }
    });
});

describe('what a shop never runs out of', () => {
    const shop = { ...tradeTable.shops.ragman, supplies: { key: 7 } };
    const stocked = {
        ...content,
        items: {
            ...content.items,
            key: {
                ...{ name: 'Key', icon: '', wornOn: [], shape: ['#'] },
                memento: {
                    ...{ stack: 5, worth: 2, drop: 1, dropsFrom: 1, sound: 'wind', picks: 'item' },
                    plan: () => [],
                },
            },
        },
        trade: { ...tradeTable, shops: { ...tradeTable.shops, ragman: shop } },
    } satisfies Content;

    it('stays on the shelf, and is made anew for whoever pays for it', () => {
        const world = createWorld();
        const [supply] = rollShelves(stocked, world, {}).ragman ?? [];
        if (!supply) throw new Error('Nothing there');
        expect(supply).toMatchObject({ price: 7, from: 'supply', item: { kind: 'key' } });
        const account: Account = {
            ...{ locker: [], scrap: 20, clothes: {}, paid: {}, collection: EMPTY_COLLECTION },
            shelves: { ragman: [supply] },
        };
        const body = { slots: [], size: { width: 1, height: 1 } };
        const buy = { type: 'buy', item: supply.item.id, shop: 'ragman', to: 'bag' } as const;
        const bought = trade(
            stocked,
            { body, level: 1 },
            { inventory: EMPTY_INVENTORY, account },
            buy,
        );
        if (typeof bought === 'string') throw new Error(bought);
        expect(bought.account).toMatchObject({ scrap: 13, shelves: { ragman: [supply] } });
        expect(bought.order).toMatchObject({ isBet: false, on: { kind: 'key' } });
    });

    it('is never refunded, as a stack that was bought back may have lost some since', () => {
        const stack = { id: 1, kind: 'key', count: 4 };
        const account: Account = {
            ...{ locker: [], scrap: 0, clothes: {}, paid: {}, shelves: {} },
            collection: EMPTY_COLLECTION,
        };
        const body = { slots: [], size: { width: 1, height: 1 } };
        const inventory = {
            ...EMPTY_INVENTORY,
            bag: [{ item: stack, x: 0, y: 0, turns: 0 as const }],
        };
        const sold = trade(
            stocked,
            { body, level: 1 },
            { inventory, account },
            { type: 'sell', item: 1, shop: 'ragman' },
        );
        if (typeof sold === 'string') throw new Error(sold);
        expect(sold.account.scrap).toBe(8);
        const buy = { type: 'buy', item: 1, shop: 'ragman', to: 'bag' } as const;
        const back = trade(stocked, { body, level: 1 }, sold, buy);
        if (typeof back === 'string') throw new Error(back);
        expect(back.account.scrap).toBe(0);
        expect(getOffer(stocked, back.account, { id: 1, kind: 'key' })).toEqual({
            price: 2,
            isRefund: false,
        });
    });

    it('sells for as much as the whole stack is worth', () => {
        expect(getSellingPrice(stocked, { id: 1, kind: 'key', count: 3 })).toBe(6);
    });
});
