import { expect, it } from 'vitest';
import type { ItemDef } from '../sim/api.ts';
import { isUnique } from '../sim/affixes.ts';
import { listBets } from '../sim/gambling.ts';
import { getDropWeight } from '../sim/items.ts';
import { getItemLevel } from '../sim/monsterDrops.ts';
import { items } from './allItems.ts';
import { content } from './gameContent.ts';
import { weaponKinds } from './weaponKinds.ts';

/** Every item level that something can have, from the first rift to the highest. */
const levels = [
    ...new Set(
        Array.from({ length: content.rift.levels.highest }, (_, index) =>
            getItemLevel({ level: index + 1 }),
        ),
    ),
];
const weapons = Object.values(items as Record<string, ItemDef>).flatMap((def) =>
    def.weapon && !isUnique(def) ? [{ ...def, weapon: def.weapon }] : [],
);

it('drops exactly one base of every kind of weapon at every item level', () => {
    for (const level of levels) {
        const kinds = weapons
            .filter((def) => getDropWeight(def, level) > 0)
            .map(({ weapon }) => weapon.kind);
        expect(kinds.sort(), `level ${level}`).toEqual(Object.keys(weaponKinds).sort());
    }
});

it('takes a bet on every kind of weapon at every item level', () => {
    for (const level of levels) {
        const bets = listBets(content, level).filter(
            (kind) => (items as Record<string, ItemDef>)[kind]?.weapon,
        );
        expect(bets, `level ${level}`).toHaveLength(Object.keys(weaponKinds).length);
    }
});

it('hits harder with the base of higher levels, at the same speed and in the same hands', () => {
    for (const kind of Object.keys(weaponKinds)) {
        const [low, high] = [Math.min(...levels), Math.max(...levels)].map((level) =>
            weapons.find((def) => def.weapon.kind === kind && getDropWeight(def, level) > 0),
        );
        if (!low || !high) throw new Error(`${kind} lacks a base`);
        expect(high.weapon.damage.min, kind).toBeGreaterThan(low.weapon.damage.min);
        expect(high.name).not.toBe(low.name);
        const { speed, fights } = low.weapon;
        expect(high.weapon).toMatchObject({ speed, fights });
        expect(high.tags).toEqual(low.tags);
        expect(high.fills).toBe(low.fills);
    }
});

it('drops everything in some rift that players can open', () => {
    for (const [kind, def] of Object.entries(items as Record<string, ItemDef>))
        if (def.drop)
            expect(
                levels.some((level) => getDropWeight(def, level) > 0),
                kind,
            ).toBe(true);
});
