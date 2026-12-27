import { describe, expect, it } from 'vitest';
import type { AffixTier } from './affixes.ts';
import { getItemWorth, getLeastWorth, getRollQuality } from './itemWorth.ts';
import type { ItemDef, RolledAffix } from './items.ts';

const look = { icon: '', wornOn: 'head', shape: ['#'] };
const affix = (...tiers: AffixTier[]) => ({
    ...({ name: 'It', kind: 'prefix', family: 'it', rollsOn: { head: 'any' } } as const),
    tiers,
});
const key: ItemDef = {
    ...{ ...look, name: 'Key' },
    memento: {
        ...{ stack: 5, worth: 7, drop: 1, dropsFrom: 1, sound: 'wind', picks: 'item' },
        plan: () => [],
    },
};
const content = {
    items: {
        cap: { ...look, name: 'Cap' },
        crown: { ...look, name: 'Crown', react: {} },
        key,
    },
    affixes: {
        plain: affix({ level: 1, min: 1, max: 5 }),
        tiered: affix({ level: 1, min: 1, max: 5 }, { level: 6, min: 6, max: 6 }),
        fixed: affix({ level: 1, min: 3, max: 3 }),
    },
    trade: {
        worth: { base: 10, affix: { worst: 2, average: 3, best: 4 }, unique: 5 },
        shops: {},
    },
};
const worthOf = (kind: string, level: number | undefined, ...affixes: RolledAffix[]) =>
    getItemWorth(content, { kind, ...(level !== undefined && { level }), affixes });
const plain = (value: number) => ({ id: 'plain', value });
const tiered = (value: number) => ({ id: 'tiered', value });

describe('what an item is worth', () => {
    it('is multiplied by each affix, by how well it rolled, and doubles every ten levels', () => {
        expect(worthOf('cap', 1)).toBe(10);
        expect(worthOf('cap', 1, plain(1))).toBe(20);
        expect(worthOf('cap', 1, plain(3))).toBe(30);
        expect(worthOf('cap', 1, plain(5))).toBe(40);
        expect(worthOf('cap', 1, plain(5), plain(1))).toBe(80);
        expect(worthOf('cap', 11, plain(5), plain(1))).toBe(160);
    });

    it('goes by the tier first, among those that the level of the item has', () => {
        const values = [1, 2, 3, 4, 5, 6].map((value) => worthOf('cap', 6, tiered(value)));
        expect(values).toEqual([...values].sort((a, b) => a - b));
        expect(new Set(values).size).toBe(6);
        // The best of the lower tier is clearly less than the only one of the higher.
        const [five = 0, six = 0] = values.slice(4);
        expect(six - five).toBeGreaterThan((values[1] ?? 0) - (values[0] ?? 0));
        // As good as it gets at level 5, and not at level 6.
        const { affixes } = content;
        expect(getRollQuality(affixes.tiered, 5, 5)).toBe(1);
        expect(getRollQuality(affixes.tiered, 6, 5)).toBeLessThan(1);
        expect(getRollQuality(affixes.tiered, 6, 6)).toBe(1);
    });

    it('counts an affix as average that always rolls the same, or that content lacks', () => {
        expect(worthOf('cap', 1, { id: 'fixed', value: 3 })).toBe(30);
        expect(worthOf('cap', 1, { id: 'gone', value: 3 })).toBe(30);
    });

    it('stays within its limits for values that nothing rolls any more', () => {
        expect(worthOf('cap', 1, plain(0))).toBe(20);
        expect(worthOf('cap', 1, plain(99))).toBe(40);
    });

    it('adds the effect of a unique, whatever its affixes', () => {
        expect(worthOf('crown', 1)).toBe(15);
        expect(worthOf('crown', 1, plain(1))).toBe(25);
        expect(worthOf('crown', 11, plain(1))).toBe(50);
    });

    it('is nothing for what players start with, and level 1 for anything else without a level', () => {
        expect(worthOf('cap', undefined)).toBe(0);
        expect(worthOf('cap', undefined, plain(1))).toBe(20);
        expect(worthOf('crown', undefined)).toBe(15);
    });

    it('is never less than the least for its rarity', () => {
        const { worth } = content.trade;
        expect(getLeastWorth(worth, 'common', 1)).toBe(10);
        expect(getLeastWorth(worth, 'rare', 11)).toBe(worthOf('cap', 11, ...[1, 1, 1].map(plain)));
    });

    it('is what a memento says, for each of a stack', () => {
        expect(getItemWorth(content, { kind: 'key', count: 3 })).toBe(21);
    });
});
