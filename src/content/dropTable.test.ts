import { expect, it } from 'vitest';
import { isUnique } from '../sim/affixes.ts';
import { getLootRank } from '../sim/monsterDrops.ts';
import { items } from './allItems.ts';
import { outfits } from './allOutfits.ts';
import { dropTable } from './dropTable.ts';
import { content } from './gameContent.ts';

it('drops every kind of item, outfit pieces among them, and the curios as uniques', () => {
    for (const { kinds } of Object.values(outfits))
        for (const kind of kinds) expect(items[kind].drop, kind).toBeGreaterThan(0);
    for (const [kind, def] of Object.entries(items)) expect(def.drop, kind).toBeGreaterThan(0);
    expect(isUnique(items.thermos)).toBe(true);
});

it('gives the boss a full legendary for sure, and a chance of a unique with 1 or 2 affixes', () => {
    const { boss } = dropTable.ranks;
    expect(boss).toMatchObject({ sure: 1, full: true, atLeast: { rarity: 'legendary', count: 1 } });
    expect(boss.unique).toBeGreaterThan(0);
    expect(dropTable.uniques).toBe('magic');
});

it('gives elites, titled monsters and the boss ranks of their own', () => {
    const buff = { stacks: 1, ticksLeft: Infinity, source: 0 };
    const rank = (kind: string, buffs: string[]) =>
        getLootRank(
            content,
            dropTable,
            kind,
            Object.fromEntries(buffs.map((name) => [name, buff])),
        );
    expect(rank('grunt', ['crowded'])).toBe(dropTable.ordinary);
    expect(rank('grunt', ['magic', 'volatile'])).toBe(dropTable.ranks.elite);
    expect(rank('brute', ['rare', 'warding'])).toBe(dropTable.ranks.titled);
    expect(rank('unhugged', ['crowded'])).toBe(dropTable.ranks.boss);
});
