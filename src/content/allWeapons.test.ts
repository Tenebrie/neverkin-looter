import { expect, it } from 'vitest';
import type { ItemDef } from '../sim/api.ts';
import { isUnique } from '../sim/affixes.ts';
import { listBets } from '../sim/gambling.ts';
import { getDropWeight } from '../sim/items.ts';
import { getItemLevel } from '../sim/monsterDrops.ts';
import { TWO_WEAPONS_SPEED } from '../sim/stats.ts';
import { items } from './allItems.ts';
import { getPowerFactor } from '../sim/powerCurve.ts';
import { getLowerBase, growBase } from './defineHigherBase.ts';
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

/** What only uniques are, so that no plain weapon has to be. */
const onlyUnique = new Set(['maul']);

it('drops every kind of weapon at every item level, and as many bases at each', () => {
    for (const level of levels) {
        const kinds = weapons
            .filter((def) => getDropWeight(def, level) > 0)
            .map(({ weapon }) => weapon.kind);
        expect([...new Set(kinds)].sort(), `level ${level}`).toEqual(
            Object.keys(weaponKinds)
                .filter((kind) => !onlyUnique.has(kind))
                .sort(),
        );
        expect(kinds, `level ${level}`).toHaveLength(weapons.length / 2);
    }
});

it('takes a bet on every weapon that drops, at every item level', () => {
    for (const level of levels) {
        const bets = listBets(content, level).filter(
            (kind) => (items as Record<string, ItemDef>)[kind]?.weapon,
        );
        expect(bets, `level ${level}`).toHaveLength(weapons.length / 2);
    }
});

it('hits harder with the base of higher levels, at the same speed and in the same hands', () => {
    const all = Object.entries(items as Record<string, ItemDef>);
    const pairs = all.flatMap(([kind, high]) => {
        const low = getLowerBase(high) as ItemDef | undefined;
        return low?.weapon && high.weapon
            ? [
                  {
                      kind,
                      low: { ...low, weapon: low.weapon },
                      high: { ...high, weapon: high.weapon },
                  },
              ]
            : [];
    });
    expect(pairs).toHaveLength(weapons.length / 2);
    for (const { kind, low, high } of pairs) {
        expect(high.weapon.damage.min, kind).toBeGreaterThan(low.weapon.damage.min);
        expect(high.name).not.toBe(low.name);
        const { speed, fights } = low.weapon;
        expect(high.weapon).toMatchObject({ speed, fights });
        expect(high.tags).toEqual(low.tags);
        expect(high.fills).toBe(low.fills);
    }
});

it('makes up for the half that a class has and that stays, so that all of it follows the curve', () => {
    const own = 10;
    const powerOf = ({ weapon, stats = {} }: ReturnType<typeof growBase>) =>
        own +
        ((weapon?.damage.min ?? 0) + (weapon?.damage.max ?? 0)) / 2 +
        (stats.attackDamage ?? 0) +
        (stats.spellPower ?? 0);
    const damage = { min: 4, max: 6 };
    const first = {
        weapon: { kind: 'spear', fights: 'melee', power: 'attack', damage },
        stats: { spellPower: 5 },
    } as const;
    expect(powerOf(first)).toBe(20);
    expect(powerOf(growBase(first, 6)) / 20).toBeCloseTo(getPowerFactor(6), 1);
    expect(powerOf(growBase(first, 11)) / 20).toBeCloseTo(getPowerFactor(11), 1);
    expect(powerOf(growBase(first, 41)) / 20).toBeCloseTo(getPowerFactor(41), 1);
});

it('drops everything in some rift that players can open', () => {
    for (const [kind, def] of Object.entries(items as Record<string, ItemDef>))
        if (def.drop)
            expect(
                levels.some((level) => getDropWeight(def, level) > 0),
                kind,
            ).toBe(true);
});

it('makes a rapier alone about as good as two swords, and worse than those with anything beside it', () => {
    const own = content.classes.sentinel.stats?.attackDamage ?? 0;
    const plain = (kind: string, level: number) => {
        const found = weapons.find(
            (def) => def.weapon.kind === kind && getDropWeight(def, level) > 0,
        );
        if (!found) throw new Error(`No ${kind} at level ${level}`);
        return found.weapon;
    };
    const rate = ({ damage, speed = 1 }: (typeof weapons)[number]['weapon'], share = 1) =>
        (((damage.min + damage.max) / 2) * share + own) * speed;
    for (const level of levels) {
        const [rapier, sword] = [plain('rapier', level), plain('sword', level)];
        const twoSwords = rate(sword) * TWO_WEAPONS_SPEED;
        expect(rate(rapier) / twoSwords, `level ${level}`).toBeCloseTo(1, 0);
        expect(rate(rapier) / twoSwords, `level ${level}`).toBeGreaterThan(0.9);
        const twoRapiers = rate(rapier, rapier.pairedShare) * TWO_WEAPONS_SPEED;
        expect(twoRapiers, `level ${level}`).toBeLessThan(twoSwords * 0.95);
    }
});
