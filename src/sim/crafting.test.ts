import { describe, expect, it } from 'vitest';
import type { AffixDef } from './affixes.ts';
import { defineAffix } from './affixes.ts';
import type { Content } from './content.ts';
import { craft, listOutcomes } from './crafting.ts';
import type { Inventory } from './inventory.ts';
import type { CraftDef, Item, ItemDef } from './items.ts';
import { createRng } from './rng.ts';

const one = { shape: ['#'], icon: '' };
const key = (weigh: CraftDef['weigh']): ItemDef => ({
    ...{ ...one, name: 'Key', wornOn: [] },
    craft: { weigh, stack: 5, worth: 1, drop: 1 },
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
    },
    affixes: {
        fire: ward(),
        gloves: ward({ rollsOn: { hands: 'any' } }),
        cold: ward({ state: { hits: 0 } }),
        shelved: ward({ shelved: true }),
        low: ward({ tiers: [{ level: 1, min: 1, max: 4 }] }),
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
    listOutcomes(content, { kind }, item, id).map((one) => one.id);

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
        craft(content, createRng(seed), inventory, { type: 'craft', tool: 2, item: 1, affix });

    it('rolls what the new affix has at the level of the item, whatever the old one had', () => {
        const value = use(carry(capWith(5, 'low')), 'low')?.bag[0]?.item.affixes?.[0]?.value;
        expect(value).toBeGreaterThan(11);
    });

    it('rolls the new affix from the same tier, in the old place', () => {
        const values = Array.from({ length: 40 }, (_, seed) => {
            const after = use(carry(capWith(5, 'alone', 'fire', 'other')), 'fire', seed);
            const affixes = after?.bag[0]?.item.affixes ?? [];
            expect(affixes.map(({ id }) => id)).toEqual(['alone', 'cold', 'other']);
            return affixes[1]?.value ?? 0;
        });
        expect([...new Set(values)].sort()).toEqual([11, 12, 13, 14]);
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
