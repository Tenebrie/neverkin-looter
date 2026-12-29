import { expect, it } from 'vitest';
import { isUnique, RARITIES } from '../sim/affixes.ts';
import { isCollected, listCollected } from '../sim/collection.ts';
import { HIGHEST_ITEM_LEVEL } from '../sim/monsterDrops.ts';
import type { ItemDef } from '../sim/items.ts';
import { getSellingPrice } from '../sim/trading.ts';
import { outfits } from './allOutfits.ts';
import { collectionTable } from './collectionTable.ts';
import { content } from './gameContent.ts';

const items: Readonly<Record<string, ItemDef>> = content.items;
const uniques = listCollected(content).filter((kind) => isUnique(items[kind] ?? {}));

it('has a reward and a hint for every unique, which doesn’t give its name away', () => {
    expect(Object.keys(collectionTable.uniques).sort()).toEqual([...uniques].sort());
    for (const kind of uniques) {
        const { name = '', hint = '' } = items[kind] ?? {};
        expect(hint, kind).not.toBe('');
        const said = hint.toLowerCase().split(/[^\p{L}]+/u);
        for (const word of name.toLowerCase().split(' ')) expect(said, kind).not.toContain(word);
    }
    // Nothing else has a use for one.
    const others = Object.keys(items).filter((kind) => !uniques.includes(kind));
    expect(others.filter((kind) => items[kind]?.hint !== undefined)).toEqual([]);
});

it('has every outfit that drops, and none that doesn’t yet', () => {
    const dropping = Object.entries(outfits).filter(([, { kinds }]) =>
        kinds.some((kind) => (items[kind]?.drop ?? 0) > 0),
    );
    expect(Object.keys(collectionTable.outfits)).toEqual(dropping.map(([name]) => name));
});

it('has a place for every piece of every outfit, and tiers for every level', () => {
    for (const { kinds } of Object.values(collectionTable.outfits))
        expect(kinds.filter((kind) => !isCollected(content, kind))).toEqual([]);
    const levels = collectionTable.tiers.flatMap(({ from, to }) =>
        Array.from({ length: to - from + 1 }, (_, index) => from + index),
    );
    expect(levels).toEqual(Array.from({ length: content.rift.levels.highest }, (_, at) => at + 1));
});

it('gives more for a common item than a shop does, and less than for a magic one', () => {
    const [magic] = [RARITIES.magic.least];
    const affixes = Array.from({ length: magic }, () => ({ id: 'any', value: 1 }));
    for (let level = 1; level <= HIGHEST_ITEM_LEVEL; level++) {
        const common = { id: 1, kind: 'softBoots', level };
        const given = collectionTable.piece(level).reduce((sum, { amount }) => sum + amount, 0);
        expect(given).toBeGreaterThan(getSellingPrice(content, common));
        expect(given).toBeLessThan(getSellingPrice(content, { ...common, affixes }));
    }
});
