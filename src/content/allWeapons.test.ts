import { expect, it } from 'vitest';
import type { ItemDef } from '../sim/api.ts';
import { isUnique } from '../sim/affixes.ts';
import { listBets } from '../sim/gambling.ts';
import { getDropWeight } from '../sim/items.ts';
import { getItemLevel } from '../sim/monsterDrops.ts';
import { items } from './allItems.ts';
import { HEAVY } from './attacks/weaponAttacks.ts';
import { getPowerFactor } from '../sim/powerCurve.ts';
import { getLowerBase, growBase, HIGHER_LEVELS } from './defineHigherBase.ts';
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
/** The level from which on there is a kind, if not from the first. */
const firstLevels: Readonly<Partial<Record<string, number>>> = { shotgun: HIGHER_LEVELS.from };
const isThere = (kind: string, level: number) => level >= (firstLevels[kind] ?? 1);
/** One of each two bases, for those kinds that begin with the first. Kinds that come later have one so far. */
const countBases = (level: number) =>
    weapons.filter(({ weapon }) => firstLevels[weapon.kind] === undefined).length / 2 +
    weapons.filter(({ weapon: { kind } }) => firstLevels[kind] && isThere(kind, level)).length;

it('drops every kind of weapon at every item level from its first on, and as many bases at each', () => {
    for (const level of levels) {
        const kinds = weapons
            .filter((def) => getDropWeight(def, level) > 0)
            .map(({ weapon }) => weapon.kind);
        expect([...new Set(kinds)].sort(), `level ${level}`).toEqual(
            Object.keys(weaponKinds)
                .filter((kind) => !onlyUnique.has(kind) && isThere(kind, level))
                .sort(),
        );
        expect(kinds, `level ${level}`).toHaveLength(countBases(level));
    }
});

it('takes a bet on every weapon that drops, at every item level', () => {
    for (const level of levels) {
        const bets = listBets(content, level).filter(
            (kind) => (items as Record<string, ItemDef>)[kind]?.weapon,
        );
        expect(bets, `level ${level}`).toHaveLength(countBases(level));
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
    expect(pairs).toHaveLength(countBases(1));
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

it('makes a rapier alone better than one sword and no better than two in a combo, and worse than those with anything beside it', () => {
    const own = content.classes.warden.stats?.attackDamage ?? 0;
    const plain = (kind: string, level: number) => {
        const found = weapons.find(
            (def) => def.weapon.kind === kind && getDropWeight(def, level) > 0,
        );
        if (!found) throw new Error(`No ${kind} at level ${level}`);
        return found.weapon;
    };
    const rate = ({ damage, speed = 1 }: (typeof weapons)[number]['weapon'], share = 1) =>
        (((damage.min + damage.max) / 2) * share + own) * speed;
    // Two light attacks and a heavy one, which both weapons do at once.
    const ofTwo = (2 + 2 * HEAVY.damage) / (2 + HEAVY.damage);
    for (const level of levels) {
        const [rapier, sword] = [plain('rapier', level), plain('sword', level)];
        const share = rate(rapier) / rate(sword);
        expect(share, `level ${level}`).toBeGreaterThan(1.15);
        expect(share, `level ${level}`).toBeLessThan(ofTwo);
        const paired = rate(rapier, rapier.pairedShare) / rate(sword);
        expect(paired, `level ${level}`).toBeLessThan(0.95);
    }
});

it('gives a one-handed weapon at most half the spell power of the best two-handed one of its level', () => {
    const powerOf = ({ stats }: ItemDef) => stats?.spellPower ?? 0;
    const all = Object.entries(items as Record<string, ItemDef>).filter(([, def]) => def.weapon);
    const found = new Set<string>();
    for (const level of levels) {
        const dropping = all.filter(([, def]) => getDropWeight(def, level) > 0);
        const isTwoHanded = ({ fills = 1 }: ItemDef) => fills > 1;
        const best = Math.max(
            ...dropping.filter(([, def]) => isTwoHanded(def)).map(([, def]) => powerOf(def)),
        );
        expect(best, `level ${level}`).toBeGreaterThan(0);
        for (const [kind, def] of dropping) {
            found.add(kind);
            if (!isTwoHanded(def))
                expect(powerOf(def), `${kind} at level ${level}`).toBeLessThanOrEqual(best / 2);
        }
    }
    // Uniques too, so that nothing goes unchecked.
    expect(found.size).toBe(all.length);
});
