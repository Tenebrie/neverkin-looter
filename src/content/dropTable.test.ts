import { expect, it } from 'vitest';
import { isUnique } from '../sim/affixes.ts';
import { createRng } from '../sim/rng.ts';
import { canEverWear, getLootRank, rollLoot } from '../sim/monsterDrops.ts';
import type { ItemDef } from '../sim/items.ts';
import { getItemDef } from '../sim/items.ts';
import { items } from './allItems.ts';
import { outfits } from './allOutfits.ts';
import { dropTable } from './dropTable.ts';
import { content } from './gameContent.ts';

it('drops every kind of item, outfit pieces among them, and the curios as uniques', () => {
    for (const { kinds } of Object.values(outfits))
        for (const kind of kinds) expect(items[kind].drop, kind).toBeGreaterThan(0);
    for (const [kind, { drop, memento }] of Object.entries<ItemDef>(items))
        expect(memento?.drop ?? drop, kind).toBeGreaterThan(0);
    expect(isUnique(items.thermos)).toBe(true);
});

it('gives every player a rare and a legendary or unique from the boss', () => {
    const { boss } = dropTable.ranks;
    expect(boss.each).toBe(true);
    expect(boss.given.map(({ rarity }) => rarity)).toEqual(['rare', 'legendary']);
    expect(boss.given[1]?.unique).toBeGreaterThan(0);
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

it.each(['sentinel', 'hexdealer'] as const)(
    'gives a %s only what they can wear for sure',
    (kind) => {
        const canWear = (def: ItemDef) => canEverWear(content, { kind }, def);
        const { boss, sideChest } = dropTable.ranks;
        const rng = createRng(4);
        for (const rank of [boss, sideChest]) {
            for (let index = 0; index < 200; index++) {
                const dropped = rollLoot(
                    ...[content, dropTable, rank, 1, rng, undefined, canWear],
                ).filter(({ kind }) => !getItemDef(content, kind).memento);
                expect(dropped).toHaveLength(rank === boss ? 2 : 3);
                for (const item of dropped)
                    expect(canWear(items[item.kind as keyof typeof items]), item.kind).toBe(true);
            }
        }
    },
);
