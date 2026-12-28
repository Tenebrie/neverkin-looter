import { describe, expect, it } from 'vitest';
import type { Content } from './content.ts';
import type { WeaponDef } from './weapons.ts';
import type { BagSpot, Inventory } from './inventory.ts';
import {
    addToBag,
    BAG,
    changeInventory,
    changeLocker,
    EMPTY_INVENTORY,
    findInTheWay,
    findRoom,
    fitToBody,
    getWornItems,
    STORAGES,
    wearIfFree,
} from './inventory.ts';
import type { BodyDef, Item } from './items.ts';
import { getCells, getRequiredLevel } from './items.ts';

const look = { icon: '' };
const content: Content = {
    room: { width: 10, height: 10 },
    actors: {},
    skills: {},
    items: {
        cap: { ...look, name: 'Cap', wornOn: 'head', shape: ['##'] },
        boot: { ...look, name: 'Boot', wornOn: 'feet', shape: ['#.', '##'] },
        wrap: { ...look, name: 'Wrap', wornOn: ['feet', 'head'], shape: ['#'] },
        dagger: { ...look, name: 'Dagger', wornOn: 'hand', shape: ['#', '#'] },
        pike: { ...look, name: 'Pike', wornOn: 'hand', fills: 2, shape: ['#', '#', '#', '#'] },
        // As wide as the bag.
        slab: {
            ...look,
            name: 'Slab',
            wornOn: 'none',
            shape: ['#'.repeat(BAG.width), '#'.repeat(BAG.width)],
        },
        row: { ...look, name: 'Row', wornOn: 'none', shape: ['#'.repeat(BAG.width)] },
    },
};
const slot = (name: string, takes: string) => ({
    name,
    label: name,
    takes,
    at: { x: 0, y: 0 },
    size: { width: 2, height: 2 },
});
/** Two hands, a head and two pairs of feet. */
const body: BodyDef = {
    slots: [
        slot('head', 'head'),
        slot('front', 'feet'),
        slot('hind', 'feet'),
        slot('main', 'hand'),
        slot('off', 'hand'),
    ],
    size: { width: 10, height: 9 },
};
const smallBody: BodyDef = { ...body, slots: [slot('head', 'head'), slot('feet', 'feet')] };

let nextId = 1;
const make = (kind: string): Item => ({ id: nextId++, kind });
const at = (x: number, y: number, turns: BagSpot['turns'] = 0): BagSpot => ({ x, y, turns });
const change = (inventory: Inventory | undefined, action: Parameters<typeof changeInventory>[3]) =>
    inventory && changeInventory(content, { body, level: 1 }, inventory, action);
const holding = (item: Item, inventory = EMPTY_INVENTORY): Inventory => ({
    ...inventory,
    held: item,
});

describe('shapes', () => {
    it('can have holes, and turn clockwise', () => {
        expect(getCells(['#.', '##'])).toEqual([
            [0, 0],
            [0, 1],
            [1, 1],
        ]);
        // ##
        // #.
        expect(getCells(['#.', '##'], 1)).toEqual([
            [1, 0],
            [0, 0],
            [0, 1],
        ]);
        expect(getCells(['###'], 1)).toEqual([
            [0, 0],
            [0, 1],
            [0, 2],
        ]);
        expect(getCells(['#.', '##'], 2)).toEqual([
            [1, 1],
            [1, 0],
            [0, 0],
        ]);
    });
});

describe('the bag', () => {
    it('lets shapes fit into each other’s holes', () => {
        const first = make('boot');
        const second = make('boot');
        const bag = [{ item: first, ...at(0, 0) }];
        // Turned twice, the second fills the hole in the first: ##, then .# below it.
        expect(findInTheWay(content, 'bag', bag, second, at(0, 0, 2))).toEqual(bag);
        expect(findInTheWay(content, 'bag', bag, second, at(1, 0, 2))).toEqual([]);
    });

    it('keeps everything inside', () => {
        const pike = make('pike');
        expect(findInTheWay(content, 'bag', [], pike, at(0, 3))).toBeUndefined();
        expect(findInTheWay(content, 'bag', [], pike, at(0, 2))).toEqual([]);
        expect(findInTheWay(content, 'bag', [], pike, at(-1, 0))).toBeUndefined();
        expect(findInTheWay(content, 'bag', [], pike, at(BAG.width - 4, 0, 1))).toEqual([]);
        expect(findInTheWay(content, 'bag', [], pike, at(BAG.width - 3, 0, 1))).toBeUndefined();
    });

    it('swaps with exactly one item in the way, but not with two', () => {
        const [cap, other, dagger] = [make('cap'), make('cap'), make('dagger')];
        const inventory: Inventory = {
            ...EMPTY_INVENTORY,
            bag: [
                { item: cap, ...at(0, 0) },
                { item: other, ...at(0, 1) },
            ],
        };
        expect(
            change(holding(dagger, inventory), { type: 'put', into: 'bag', spot: at(1, 0) }),
        ).toBeUndefined();
        const swapped = change(holding(dagger, inventory), {
            type: 'put',
            into: 'bag',
            spot: at(1, 1),
        });
        expect(swapped?.held).toBe(other);
        expect(swapped?.bag.map(({ item }) => item)).toEqual([cap, dagger]);
        const put = change(holding(dagger, inventory), {
            type: 'put',
            into: 'bag',
            spot: at(5, 0),
        });
        expect(put?.held).toBeUndefined();
        expect(put?.bag).toHaveLength(3);
    });

    it('takes from anywhere, but only with a free hand', () => {
        const [cap, dagger] = [make('cap'), make('dagger')];
        const inventory: Inventory = {
            bag: [{ item: cap, ...at(0, 0) }],
            worn: { main: dagger },
        };
        expect(change(inventory, { type: 'take', item: cap.id })).toEqual({
            bag: [],
            worn: { main: dagger },
            held: cap,
        });
        expect(change(inventory, { type: 'take', item: dagger.id })?.worn).toEqual({});
        expect(change(holding(make('cap'), inventory), { type: 'take', item: cap.id })).toBe(
            undefined,
        );
    });

    it('finds room row by row, and turns things if that is the only way', () => {
        const slab = { item: make('slab'), ...at(0, 0) };
        const pike = make('pike');
        expect(findRoom(content, 'bag', [], pike)).toEqual(at(0, 0));
        // Rows 2 to 5 are left: four rows, enough to stand upright.
        expect(findRoom(content, 'bag', [slab], pike)).toEqual(at(0, 2));
        const other = { item: make('slab'), ...at(0, 2) };
        expect(findRoom(content, 'bag', [slab, other], pike)).toEqual(at(0, 4, 1));
        const full = [slab, other, { item: make('slab'), ...at(0, 4) }];
        expect(addToBag(content, { ...EMPTY_INVENTORY, bag: full }, pike)).toBeUndefined();
    });
});

describe('wearing', () => {
    it('only in slots that take it', () => {
        const cap = make('cap');
        expect(change(holding(cap), { type: 'wear', slot: 'main' })).toBeUndefined();
        expect(change(holding(cap), { type: 'wear', slot: 'head' })).toEqual({
            bag: [],
            worn: { head: cap },
        });
    });

    it('in any of several slots that take the same', () => {
        const [first, second] = [make('boot'), make('boot')];
        const worn = change(change(holding(first), { type: 'wear', slot: 'hind' }), {
            type: 'equip',
            item: second.id,
        });
        expect(worn).toBeUndefined();
        const inBag = { ...EMPTY_INVENTORY, bag: [{ item: second, ...at(0, 0) }] };
        const both = change(change(holding(first, inBag), { type: 'wear', slot: 'hind' }), {
            type: 'equip',
            item: second.id,
        });
        expect(both?.worn).toEqual({ hind: first, front: second });
    });

    it('in slots of each kind that it fits', () => {
        const wrap = make('wrap');
        expect(change(holding(wrap), { type: 'wear', slot: 'front' })?.worn).toEqual({
            front: wrap,
        });
        expect(change(holding(wrap), { type: 'wear', slot: 'head' })?.worn).toEqual({ head: wrap });
        expect(change(holding(wrap), { type: 'wear', slot: 'main' })).toBeUndefined();
    });

    it('swaps with what was worn there', () => {
        const [old, cap] = [make('cap'), make('cap')];
        const swapped = change(holding(cap, { bag: [], worn: { head: old } }), {
            type: 'wear',
            slot: 'head',
        });
        expect(swapped).toEqual({ bag: [], worn: { head: cap }, held: old });
    });

    it('fills both hands with something that takes two', () => {
        const pike = make('pike');
        const inventory = change(holding(pike), { type: 'wear', slot: 'off' });
        expect(inventory?.worn).toEqual({ off: pike, main: pike });
        expect(getWornItems(inventory ?? EMPTY_INVENTORY)).toEqual([pike]);
        // Taking it from either hand empties both.
        expect(change(inventory, { type: 'take', item: pike.id })?.worn).toEqual({});
        // Something for one hand replaces it in both.
        const dagger = make('dagger');
        const replaced = change(inventory && holding(dagger, inventory), {
            type: 'wear',
            slot: 'main',
        });
        expect(replaced).toEqual({ bag: [], worn: { main: dagger }, held: pike });
    });

    it('holds the one in the slot, and puts the other hand’s in the bag', () => {
        const [left, right, pike] = [make('dagger'), make('dagger'), make('pike')];
        const inventory = holding(pike, { bag: [], worn: { main: left, off: right } });
        const changed = change(inventory, { type: 'wear', slot: 'main' });
        expect(changed?.worn).toEqual({ main: pike, off: pike });
        expect(changed?.held).toBe(left);
        expect(changed?.bag.map(({ item }) => item)).toEqual([right]);
    });

    it('from the bag in one go, where it fits best', () => {
        const [first, second, cap] = [make('dagger'), make('dagger'), make('cap')];
        const inventory: Inventory = {
            bag: [
                { item: first, ...at(3, 2) },
                { item: second, ...at(5, 2) },
            ],
            worn: { head: cap },
        };
        const one = change(inventory, { type: 'equip', item: first.id });
        const two = change(one, { type: 'equip', item: second.id });
        expect(two?.worn).toEqual({ head: cap, main: first, off: second });
        // A third takes the place of the first, which goes where the third was.
        const third = make('dagger');
        const three = change(two && { ...two, bag: [{ item: third, ...at(8, 0) }] }, {
            type: 'equip',
            item: third.id,
        });
        expect(three?.worn.main).toBe(third);
        expect(three?.bag).toEqual([{ item: first, ...at(8, 0) }]);
    });

    it('takes things off into the bag, if there is room', () => {
        const cap = make('cap');
        expect(change({ bag: [], worn: { head: cap } }, { type: 'unequip', slot: 'head' })).toEqual(
            { bag: [{ item: cap, ...at(0, 0) }], worn: {} },
        );
        const full = [0, 2, 4].map((y) => ({ item: make('slab'), ...at(0, y) }));
        expect(change({ bag: full, worn: { head: cap } }, { type: 'unequip', slot: 'head' })).toBe(
            undefined,
        );
    });
});

describe('a slot that nobody has', () => {
    // What every object has, whatever it holds.
    it.each(['constructor', 'toString', '__proto__'])(
        'holds nothing, also by the name %s',
        (slot) => {
            expect(change(EMPTY_INVENTORY, { type: 'unequip', slot })).toBeUndefined();
            expect(change(holding(make('cap')), { type: 'wear', slot })).toBeUndefined();
        },
    );
});

describe('another body', () => {
    it('keeps what it can wear, and packs or leaves the rest', () => {
        const [cap, front, hind, pike, held] = ['cap', 'boot', 'boot', 'pike', 'dagger'].map(
            make,
        ) as [Item, Item, Item, Item, Item];
        const inventory: Inventory = {
            bag: [
                ...[0, 2].map((y) => ({ item: make('slab'), ...at(0, y) })),
                { item: make('row'), ...at(0, 4) },
            ],
            worn: { head: cap, front, hind, main: pike, off: pike },
            held,
        };
        const { inventory: fitted, left } = fitToBody(content, smallBody, inventory);
        expect(fitted.worn).toEqual({ head: cap });
        expect(fitted.held).toBeUndefined();
        // One row is left: room for the dagger and the pike on their sides, but not for boots.
        expect(fitted.bag.map(({ item }) => item.kind)).toEqual([
            'slab',
            'slab',
            'row',
            'dagger',
            'pike',
        ]);
        expect(left).toEqual([front, hind]);
    });
});

describe('something from the ground', () => {
    const weapon: WeaponDef = {
        ...{ kind: 'club', fights: 'melee', power: 'attack' },
        damage: { min: 1, max: 2 },
    };
    const armed: Content = {
        ...content,
        items: Object.fromEntries(
            Object.entries(content.items ?? {}).map(([kind, def]) => [
                kind,
                def.wornOn === 'hand' ? { ...def, weapon } : def,
            ]),
        ),
    };
    const pickUp = (item: Item, worn: Inventory['worn']) =>
        wearIfFree(armed, { body, level: 1 }, { bag: [], worn }, item)?.worn;

    it('is worn at once where nothing is, also in the second of two such slots', () => {
        const [first, second, third] = [make('boot'), make('boot'), make('boot')];
        expect(pickUp(first, {})).toEqual({ front: first });
        expect(pickUp(second, { front: first })).toEqual({ front: first, hind: second });
        expect(pickUp(third, { front: first, hind: second })).toBeUndefined();
        expect(pickUp(make('slab'), {})).toBeUndefined();
    });

    it('goes in the hand only if both are empty, for a weapon', () => {
        const [dagger, pike] = [make('dagger'), make('pike')];
        expect(pickUp(dagger, {})).toEqual({ main: dagger });
        expect(pickUp(pike, {})).toEqual({ main: pike, off: pike });
        expect(pickUp(make('dagger'), { main: dagger })).toBeUndefined();
        expect(pickUp(pike, { off: dagger })).toBeUndefined();
    });
});

describe('a locker', () => {
    const [cap, boot] = [make('cap'), make('boot')];
    const inBag: Inventory = { bag: [{ item: cap, ...at(0, 0) }], worn: {} };

    it('takes what is held, and hands over the one thing in its way', () => {
        const put = { type: 'put', into: 'locker', spot: at(3, 9) } as const;
        const first = changeLocker(content, { inventory: holding(cap), locker: [] }, put);
        expect(first).toEqual({
            inventory: EMPTY_INVENTORY,
            locker: [{ item: cap, ...at(3, 9) }],
        });
        const { locker = [] } = first ?? {};
        expect(changeLocker(content, { inventory: holding(boot), locker }, put)).toEqual({
            inventory: holding(cap),
            locker: [{ item: boot, ...at(3, 9) }],
        });
        // It is larger than the bag, but not endless.
        const below = { ...put, spot: at(0, STORAGES.locker.height) };
        expect(
            changeLocker(content, { inventory: holding(cap), locker: [] }, below),
        ).toBeUndefined();
        // What is meant for the bag is not for the locker.
        const toBag = { ...put, into: 'bag' } as const;
        expect(
            changeLocker(content, { inventory: holding(cap), locker: [] }, toBag),
        ).toBeUndefined();
        expect(change(holding(cap), put)).toBeUndefined();
    });

    it('sends things across and back, unless there is no room', () => {
        const move = { type: 'move', item: cap.id } as const;
        const stored = changeLocker(content, { inventory: inBag, locker: [] }, move);
        expect(stored).toEqual({
            inventory: EMPTY_INVENTORY,
            locker: [{ item: cap, ...at(0, 0) }],
        });
        expect(stored && changeLocker(content, stored, move)).toEqual({
            inventory: inBag,
            locker: [],
        });
        const rows = (count: number) =>
            Array.from({ length: count }, (_, y) => ({ item: make('row'), ...at(0, y) }));
        const full = rows(STORAGES.locker.height);
        expect(changeLocker(content, { inventory: inBag, locker: full }, move)).toBeUndefined();
        const fullBag = { bag: rows(BAG.height), worn: {} };
        const locker = [{ item: cap, ...at(0, 0) }];
        expect(changeLocker(content, { inventory: fullBag, locker }, move)).toBeUndefined();
        // It can still be taken in hand, if that is free.
        const take = { type: 'take', item: cap.id } as const;
        expect(changeLocker(content, { inventory: fullBag, locker }, take)).toEqual({
            inventory: { ...fullBag, held: cap },
            locker: [],
        });
        expect(changeLocker(content, { inventory: holding(boot), locker }, take)).toBeUndefined();
    });
});

describe('the level that an item takes', () => {
    const { cap } = content.items ?? {};
    if (!cap) throw new Error('No cap');
    const dropping = (from: number) => ({ ...cap, dropLevels: { from } });
    const levelled: Content = {
        ...content,
        items: { ...content.items, cap: dropping(6), hat: dropping(1) },
    };

    it('is two below where its base drops, and none for the first ones', () => {
        expect([1, 2, 3, 4, 6].map((from) => getRequiredLevel(dropping(from)))).toEqual([
            ...[1, 1, 1, 2, 4],
        ]);
        expect(getRequiredLevel({})).toBe(1);
    });

    it('keeps it from being put on before, but not from anything else', () => {
        const high = make('cap');
        const bag = [{ item: high, ...at(0, 0) }];
        const as = (level: number, now: Inventory, action: Parameters<typeof change>[1]) =>
            changeInventory(levelled, { body, level }, now, action);
        const wear = { type: 'wear', slot: 'head' } as const;
        expect(as(3, { bag, worn: {} }, { type: 'equip', item: high.id })).toBeUndefined();
        expect(as(3, holding(high), wear)).toBeUndefined();
        expect(wearIfFree(levelled, { body, level: 3 }, EMPTY_INVENTORY, high)).toBeUndefined();
        expect(as(4, { bag, worn: {} }, { type: 'equip', item: high.id })?.worn).toEqual({
            head: high,
        });
        expect(as(4, holding(high), wear)?.worn).toEqual({ head: high });
        expect(as(3, { bag, worn: {} }, { type: 'take', item: high.id })?.held).toBe(high);
    });

    it('leaves what is worn already, also in another body and for something else that is put on', () => {
        const [high, boot] = [make('cap'), make('boot')];
        const worn = { head: high };
        const both = changeInventory(
            levelled,
            { body, level: 1 },
            { bag: [], worn, held: boot },
            {
                ...{ type: 'wear', slot: 'front' },
            },
        );
        expect(both?.worn).toEqual({ head: high, front: boot });
        expect(fitToBody(levelled, smallBody, { bag: [], worn }).inventory.worn).toEqual(worn);
    });
});
