import { describe, expect, it } from 'vitest';
import type { AffixDef } from './affixes.ts';
import { defineAffix } from './affixes.ts';
import type { Content } from './content.ts';
import type { MementoDef } from './crafting.ts';
import {
    craft,
    getRollShare,
    listAdditions,
    listOutcomes,
    listRaises,
    listReplacements,
    listTurns,
    rollAt,
} from './crafting.ts';
import type { Inventory } from './inventory.ts';
import type { Item, ItemDef } from './items.ts';
import { createRng } from './rng.ts';

const one = { shape: ['#'], icon: '' };
const memento = (used: MementoDef): ItemDef => ({ ...one, name: 'It', wornOn: [], memento: used });
const each = { stack: 5, worth: 1, drop: 1, dropsFrom: 1, sound: 'wind' } as const;
const key = (weigh: (steps: number, size: number) => number): ItemDef =>
    memento({
        ...each,
        picks: 'affix',
        plan: (content, item, affix) => listTurns(content, item, affix, weigh),
    });
const ward = (more: Partial<AffixDef> = {}) =>
    defineAffix({
        ...{ name: 'Ward', kind: 'prefix', family: 'ward', rollsOn: { head: 'any' } },
        tiers: [
            { level: 1, min: 1, max: 4 },
            { level: 5, min: 11, max: 14 },
        ],
        ...more,
    });
const content = {
    actors: {},
    skills: {},
    room: { width: 10, height: 10, obstacles: [] },
    items: {
        cap: { ...one, name: 'Cap', wornOn: 'head' },
        next: key((steps) => (steps === 1 ? 1 : 0)),
        previous: key((steps, size) => (steps === size - 1 ? 1 : 0)),
        adder: memento({ ...each, picks: 'item', plan: listAdditions }),
        raiser: memento({ ...each, picks: 'affix', plan: listRaises }),
        shaker: memento({ ...each, picks: 'affix', plan: listReplacements }),
    },
    affixes: {
        fire: ward(),
        gloves: ward({ rollsOn: { hands: 'any' } }),
        cold: ward({ state: { hits: 0 } }),
        shelved: ward({ shelved: true }),
        low: ward({ tiers: [{ level: 1, min: 1, max: 4 }] }),
        wide: ward({
            family: 'wide',
            tiers: [
                { level: 1, min: 1, max: 11 },
                { level: 5, min: 20, max: 23 },
            ],
        }),
        sole: ward({
            family: 'sole',
            tiers: [
                { level: 1, min: 1, max: 1 },
                { level: 5, min: 11, max: 12 },
            ],
        }),
        other: ward({ family: 'other' }),
        static: ward({ grows: true }),
        alone: ward({ family: 'alone' }),
        // Two that make the item something, and one that asks for the first.
        hot: ward({ family: 'altered', alters: { tags: ['hot'] } }),
        icy: ward({ family: 'altered', alters: { tags: ['icy'] } }),
        steam: ward({ family: 'mist', rollsOn: { head: ['hot'] } }),
        fog: ward({ family: 'mist', rollsOn: { head: ['icy'] } }),
        dew: ward({ family: 'mist', rollsOn: { head: ['hot', 'icy'] } }),
    },
} as unknown as Content;

const capWith = (level: number, ...ids: string[]): Item => ({
    ...{ id: 1, kind: 'cap', level },
    affixes: ids.map((id) => ({ id, value: 99 })),
});
const turn = (kind: string, item: Item, id: string) =>
    listOutcomes(content, { kind }, item, id).flatMap(({ affixes }) =>
        affixes.filter((one) => one.value === undefined).map((one) => one.id),
    );

describe('the wheel of a family', () => {
    it('goes on to the next one and wraps around, both ways', () => {
        expect(turn('next', capWith(1, 'low'), 'low')).toEqual(['static']);
        expect(turn('next', capWith(1, 'static'), 'static')).toEqual(['fire']);
        expect(turn('previous', capWith(1, 'fire'), 'fire')).toEqual(['static']);
    });

    it('skips what the item could not have rolled', () => {
        expect(turn('next', capWith(1, 'fire'), 'fire')).toEqual(['cold']);
        expect(turn('next', capWith(1, 'cold'), 'cold')).toEqual(['low']);
    });

    it('goes all the way around at any level, also with members of fewer tiers', () => {
        for (const level of [1, 5]) {
            const seen = ['fire'];
            for (let turns = 0; turns < 4; turns++) {
                const now = seen.at(-1) ?? '';
                const [next = ''] = turn('next', capWith(level, now), now);
                expect(turn('previous', capWith(level, next), next)).toEqual([now]);
                seen.push(next);
            }
            expect(seen).toEqual(['fire', 'cold', 'low', 'static', 'fire']);
        }
    });

    it('does not turn one that is alone, or that is not there', () => {
        expect(turn('next', capWith(1, 'alone'), 'alone')).toEqual([]);
        expect(turn('next', capWith(1, 'alone'), 'fire')).toEqual([]);
        expect(turn('cap', capWith(1, 'fire'), 'fire')).toEqual([]);
    });

    it('goes by what the other affixes make of the item', () => {
        expect(turn('next', capWith(1, 'hot', 'steam'), 'steam')).toEqual(['dew']);
        expect(turn('next', capWith(1, 'icy', 'dew'), 'dew')).toEqual(['fog']);
        expect(turn('next', capWith(1, 'hot', 'steam'), 'hot')).toEqual(['icy']);
        // What no longer fits stays, and can still be turned into what does.
        expect(turn('next', capWith(1, 'icy', 'steam'), 'steam')).toEqual(['fog']);
    });
});

describe('using a key', () => {
    const carry = (item: Item, count?: number): Inventory => ({
        bag: [
            { x: 0, y: 0, turns: 0, item: { id: 2, kind: 'next', ...(count && { count }) } },
            { x: 1, y: 0, turns: 0, item },
        ],
        worn: {},
    });
    const use = (inventory: Inventory, affix: string, seed = 1) =>
        craft(content, createRng(seed), inventory, { type: 'craft', tool: 2, item: 1, affix })
            ?.inventory;

    it('rolls what the new affix has at the level of the item, whatever the old one had', () => {
        const values = Array.from(
            { length: 40 },
            (_, seed) =>
                use(carry(capWith(5, 'low')), 'low', seed)?.bag[0]?.item.affixes?.[0]?.value ?? 0,
        );
        expect(Math.max(...values)).toBeGreaterThan(4);
    });

    it('rolls the new affix from any of its tiers, in the old place', () => {
        const values = Array.from({ length: 100 }, (_, seed) => {
            const after = use(carry(capWith(5, 'alone', 'fire', 'other')), 'fire', seed);
            const affixes = after?.bag[0]?.item.affixes ?? [];
            expect(affixes.map(({ id }) => id)).toEqual(['alone', 'cold', 'other']);
            return affixes[1]?.value ?? 0;
        });
        expect([...new Set(values)].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 11, 12, 13, 14]);
    });

    it('uses up one key of the stack, and the last one', () => {
        expect(use(carry(capWith(1, 'fire'), 3), 'fire')?.bag[0]?.item).toMatchObject({ count: 2 });
        const two = use(carry(capWith(1, 'fire'), 2), 'fire')?.bag[0]?.item;
        expect(two).toEqual({ id: 2, kind: 'next' });
        expect(use(carry(capWith(1, 'fire')), 'fire')?.bag).toHaveLength(1);
    });

    it('takes nothing for what does not work', () => {
        expect(use(carry(capWith(1, 'alone')), 'alone')).toBeUndefined();
        expect(use(carry(capWith(1, 'fire')), 'cold')).toBeUndefined();
    });

    it('forgets what the old affix remembered, and keeps the rest', () => {
        const item: Item = {
            ...capWith(1, 'cold', 'other'),
            state: { version: 3, affixes: { cold: { hits: 9 }, other: { hits: 2 } } },
        };
        const { state } = use(carry(item), 'cold')?.bag[0]?.item ?? {};
        expect(state).toEqual({ version: 4, affixes: { other: { hits: 2 } } });
    });

    it('changes what is worn in every slot that it fills', () => {
        const item = capWith(1, 'fire');
        const { bag } = carry(item, 2);
        const after = use({ bag: bag.slice(0, 1), worn: { left: item, right: item } }, 'fire');
        expect(after?.worn.left?.affixes?.[0]?.id).toBe('cold');
        expect(after?.worn.right).toBe(after?.worn.left);
    });
});

describe('what else an item could have', () => {
    // Its own affixes have places of their own, so that room and families are easy to tell.
    const affixes: Content['affixes'] = {
        a1: ward({ family: 'a' }),
        a2: ward({ family: 'a' }),
        b: ward({ family: 'b' }),
        c: ward({ family: 'c' }),
        late: ward({ family: 'late', tiers: [{ level: 9, min: 1, max: 2 }] }),
        x: ward({ family: 'x', kind: 'suffix' }),
        y: ward({ family: 'y', kind: 'suffix' }),
        z: ward({ family: 'z', kind: 'suffix' }),
    };
    const cap = (...ids: string[]) => capWith(1, ...ids);
    const own = { ...content, affixes };
    const listNew = (possible: ReturnType<typeof listAdditions>) =>
        possible.flatMap(({ affixes: all }) =>
            all.filter((one) => one.value === undefined).map((one) => one.id),
        );
    const add = (...ids: string[]) => listNew(listAdditions(own, cap(...ids)));

    it('is one of each family, and as many of a kind as its rarity then has', () => {
        expect(add()).toEqual(['a1', 'a2', 'b', 'c', 'x', 'y', 'z']);
        // Still magic with two, which are one of each kind.
        expect(add('b')).toEqual(['x', 'y', 'z']);
        // The third one makes it rare, with room for two of each.
        expect(add('b', 'x')).toEqual(['a1', 'a2', 'c', 'y', 'z']);
        expect(add('b', 'x', 'c')).toEqual(['y', 'z']);
        expect(add('b', 'x', 'c', 'y')).toEqual(['a1', 'a2', 'z']);
        expect(add('a2', 'b', 'c', 'x', 'y')).toEqual(['z']);
        expect(add('a2', 'b', 'c', 'x', 'y', 'z')).toEqual([]);
    });

    it('is as likely of each family, however many are in it', () => {
        const weights = listAdditions(own, cap()).map(({ weight }) => weight);
        expect(weights).toEqual([0.5, 0.5, 1, 1, 1, 1, 1]);
    });

    it('is one that is guaranteed, unless it has one', () => {
        const sure = {
            ...own,
            affixes: { ...affixes, sure: ward({ family: 's', guaranteed: true }) },
        };
        expect(listNew(listAdditions(sure, cap()))).toEqual(['sure']);
        expect(listNew(listAdditions(sure, cap('sure')))).toEqual(['x', 'y', 'z']);
    });

    it('goes by what its affixes make of the item', () => {
        const mist = listNew(listAdditions(content, cap('hot', 'fire')));
        // Neither has room for another prefix, so nothing fits while there are no suffixes.
        expect(mist).toEqual(['steam', 'dew', 'other', 'alone'].filter((id) => mist.includes(id)));
        expect(mist).not.toContain('fog');
    });

    it('takes the place of an affix of its kind, and is never the same again', () => {
        const replace = (id: string, ...ids: string[]) => {
            const item = cap(...ids);
            const affix = item.affixes?.find((one) => one.id === id);
            if (!affix) throw new Error('Not there');
            const possible = listReplacements(own, item, affix);
            for (const { affixes: all } of possible) expect(all).toHaveLength(ids.length);
            return listNew(possible);
        };
        expect(replace('a1', 'a1', 'x')).toEqual(['a2', 'b', 'c']);
        expect(replace('a1', 'a1')).toEqual(['a2', 'b', 'c']);
        expect(replace('x', 'x')).toEqual(['y', 'z']);
    });

    it('gives a rare a name once it is one', () => {
        const named = { ...own, rareNames: { first: ['Grim'], second: { head: ['Lid'] } } };
        const use = (item: Item) =>
            craft(
                { ...named, items: content.items ?? {} },
                createRng(1),
                {
                    bag: [
                        { x: 0, y: 0, turns: 0, item: { id: 2, kind: 'adder' } },
                        { x: 1, y: 0, turns: 0, item },
                    ],
                    worn: {},
                },
                { type: 'craft', tool: 2, item: 1, affix: null },
            )?.inventory.bag[0]?.item;
        expect(use(cap())?.affixes).toHaveLength(1);
        expect(use(cap('b'))?.name).toBeUndefined();
        expect(use(cap('b', 'x'))?.name).toBe('Grim Lid');
        expect(use({ ...cap('b', 'x', 'c'), name: 'Old Hat' })?.name).toBe('Old Hat');
    });

    it('is only for those that pick an affix or the whole item, as the memento does', () => {
        const on = (kind: string, id: string | null) =>
            listOutcomes(own, { kind }, cap('b'), id).length > 0;
        expect([on('adder', null), on('adder', 'b'), on('adder', 'gone')]).toEqual([
            true,
            false,
            false,
        ]);
        expect([on('shaker', 'b'), on('shaker', null), on('shaker', 'gone')]).toEqual([
            true,
            false,
            false,
        ]);
        // Nor on each other.
        expect(listOutcomes(own, { kind: 'adder' }, { id: 3, kind: 'shaker' }, null)).toEqual([]);
    });
});

it('knows how well an affix rolled, and what another would be if it had rolled so well', () => {
    const roll = (id: string, value: number) => ({ id, value });
    const cap = capWith(5);
    expect(getRollShare(content, cap, roll('fire', 11))).toBe(0);
    expect(getRollShare(content, cap, roll('fire', 14))).toBe(1);
    expect(getRollShare(content, cap, roll('low', 99))).toBe(1);
    expect(rollAt(content, cap, roll('low', 1), 1)).toEqual(roll('low', 4));
    const same = roll('low', 4);
    expect(rollAt(content, cap, same, 1)).toBe(same);
    // Each stays in the tier that it has.
    expect(getRollShare(content, cap, roll('fire', 4))).toBe(1);
    expect(rollAt(content, cap, roll('fire', 2), 1)).toEqual(roll('fire', 4));
});

it('raises an affix by one tier at a time, where it rolls as well as it did', () => {
    const raise = (level: number, id: string, value: number, seed: number) => {
        const item = { ...capWith(level), affixes: [{ id, value }] };
        const bag = [
            { x: 0, y: 0, turns: 0 as const, item: { id: 9, kind: 'raiser' } },
            { x: 1, y: 0, turns: 0 as const, item },
        ];
        const action = { type: 'craft', tool: 9, item: item.id, affix: id } as const;
        const made = craft(content, createRng(seed), { bag, worn: {} }, action);
        return made?.inventory.bag[0]?.item.affixes?.[0]?.value;
    };
    // Whatever the dice say: the best stays the best, and the worst the worst.
    for (let seed = 0; seed < 20; seed++)
        expect([1, 2, 3, 4].map((value) => raise(5, 'fire', value, seed))).toEqual([
            11, 12, 13, 14,
        ]);
    // Wider or narrower, it is about as far along.
    expect([1, 5, 6, 11].map((value) => raise(5, 'wide', value, 1))).toEqual([20, 21, 22, 23]);
    // Where all rolls are the same, there is nothing to go by.
    const raised = new Set(Array.from({ length: 60 }, (_, seed) => raise(5, 'sole', 1, seed)));
    expect([...raised].sort()).toEqual([11, 12]);
    // Even if a value is better than its tier has it, as on an item from before the tiers changed.
    expect(raise(5, 'fire', 10, 1)).toBeGreaterThanOrEqual(10);
    // Already the best there, as its better tier opens at level 5, or as it has only one.
    expect(raise(5, 'fire', 11, 1)).toBeUndefined();
    expect(raise(4, 'fire', 1, 1)).toBeUndefined();
    expect(raise(5, 'low', 1, 1)).toBeUndefined();
});
