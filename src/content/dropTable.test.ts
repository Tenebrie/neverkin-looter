import { expect, it } from 'vitest';
import { isUnique } from '../sim/affixes.ts';
import { getLootRank } from '../sim/monsterDrops.ts';
import { items } from './allItems.ts';
import { outfits } from './allOutfits.ts';
import { dropTable } from './dropTable.ts';
import { content } from './gameContent.ts';

it('drops base items, every outfit piece among them, and never a unique', () => {
    const dropping = Object.entries(items).filter(([, def]) => (def.drop ?? 0) > 0);
    for (const [kind, def] of dropping) expect(isUnique(def), kind).toBe(false);
    for (const { kinds } of Object.values(outfits))
        for (const kind of kinds) expect(items[kind].drop, kind).toBeGreaterThan(0);
    for (const [kind, def] of Object.entries(items))
        if (!isUnique(def)) expect(def.drop, kind).toBeGreaterThan(0);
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
