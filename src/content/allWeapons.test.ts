import { expect, it } from 'vitest';
import type { ItemDef } from '../sim/api.ts';
import { isUnique } from '../sim/affixes.ts';
import { listBets } from '../sim/gambling.ts';
import { getDropWeight } from '../sim/items.ts';
import { HIGHEST_ITEM_LEVEL } from '../sim/monsterDrops.ts';
import { items } from './allItems.ts';
import { content } from './gameContent.ts';
import { weaponKinds } from './weaponKinds.ts';

const levels = Array.from({ length: HIGHEST_ITEM_LEVEL }, (_, index) => index + 1);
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
        const [low, high] = [1, HIGHEST_ITEM_LEVEL].map((level) =>
            weapons.find((def) => def.weapon.kind === kind && getDropWeight(def, level) > 0),
        );
        if (!low || !high) throw new Error(`${kind} lacks a base`);
        expect(high.weapon.damage.min, kind).toBeGreaterThan(low.weapon.damage.min);
        expect(high.name).not.toBe(low.name);
        const { speed, tags, fights } = low.weapon;
        expect(high.weapon).toMatchObject({ speed, fights, ...(tags && { tags }) });
        expect(high.fills).toBe(low.fills);
    }
});
