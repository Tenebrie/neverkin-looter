import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import type { WeaponDef } from '../sim/weapons.ts';
import { describeAffix, formatChange, listBaseStats } from './statText.ts';

const content: Content = { room: { width: 1, height: 1 }, actors: {}, skills: {} };

it('makes damage the main stat of a weapon, with its speed also at 100%', () => {
    const attackDamage = {
        stat: 'weaponDamage',
        name: 'Attack Damage',
        label: 'Attack Damage',
        value: '3–6.5',
    };
    const speed = {
        stat: 'attackSpeed',
        name: 'Attack Speed',
        label: 'Attack Speed',
        value: '100%',
    };
    const perSecond = {
        ...{ stat: 'damagePerSecond', value: '4.8' },
        ...{ name: 'Damage per Second', label: 'Damage per Second' },
    };
    const weapon: WeaponDef = {
        ...{ kind: 'club', fights: 'melee', power: 'attack' },
        damage: { min: 3, max: 6.52 },
    };
    expect(listBaseStats(content, { weapon })).toEqual({
        main: attackDamage,
        second: speed,
        third: perSecond,
        others: [],
    });
    const heavy = listBaseStats(content, {
        weapon: { ...weapon, speed: 0.85 },
        stats: { armor: 2 },
    });
    expect(heavy.main).toEqual(attackDamage);
    expect(heavy.second?.value).toBe('85%');
    expect(heavy.others).toEqual([{ stat: 'armor', name: 'Armor', label: 'Armor', value: '2' }]);
});

it('goes by a fixed order for the main stat, the second and the others, however the item lists them', () => {
    const stats = { fortitude: 0.25, coldResistance: 20, fireResistance: 60, health: 5, armor: 4 };
    const { main, second, others } = listBaseStats(content, { stats });
    expect(main).toEqual({ stat: 'armor', name: 'Armor', label: 'Armor', value: '4' });
    expect(second).toEqual({ stat: 'health', name: 'Health', label: 'Health', value: '5' });
    expect(others).toEqual([
        { stat: 'fortitude', name: 'Fortitude', label: 'Fortitude', value: '25%' },
        { stat: 'fireResistance', name: 'fire Resistance', label: 'fire Resistance', value: '60%' },
        { stat: 'coldResistance', name: 'cold Resistance', label: 'cold Resistance', value: '20%' },
    ]);
});

it('has no main stat without any, and leaves out zeroes', () => {
    expect(listBaseStats(content, {})).toEqual({ others: [] });
    expect(listBaseStats(content, { stats: { armor: 0 } })).toEqual({ others: [] });
});

it('says what a weapon deals in a second, with all of its pellets, and as it is in hand', () => {
    const weapon: WeaponDef = {
        ...{ kind: 'shotgun', fights: 'ranged', power: 'attack' },
        ...{ damage: { min: 24, max: 36 }, speed: 0.75, pellets: { count: 6, less: 0.75 } },
    };
    expect(listBaseStats(content, { weapon }).third?.value).toBe('33.8');
    const inHand = { ...weapon, damage: { min: 12, max: 18 } };
    const halved = listBaseStats(content, { weapon }, inHand);
    expect([halved.main?.value, halved.third?.value]).toEqual(['12–18', '16.9']);
});

it('says how much more or less there is by the numbers that show, always with a sign', () => {
    // 5.2 and 11.9, though it is 6.62 before both are rounded.
    expect(formatChange('damagePerSecond', 5.24, 11.86)).toBe('+6.7');
    expect(formatChange('armor', 12, 4)).toBe('−8');
    expect(formatChange('fireResistance', 60, 0)).toBe('−60%');
    expect(formatChange('vampirism', 0.02, 0.05)).toBe('+3%');
    expect(formatChange('naturalHealthRecovery', 0, 0.5)).toBe('+0.5/s');
    expect(formatChange('recentlyLonger', 1, 0.5)).toBe('−0.5 s');
    expect(formatChange('armor', 1.01, 1.04)).toBeUndefined();
});

it('names what an affix aligns before what comes with that', () => {
    const aligned = {
        ...content,
        damageTypes: { fire: { name: 'Fire' } },
        affixes: {
            hot: {
                ...{ name: 'Hot', kind: 'prefix', tiers: [{ level: 1, min: 30, max: 30 }] },
                types: (value: number) => ({ fire: value / 100 }),
                stats: () => ({ fireBuildUp: 0.1 }),
            },
        },
    } as unknown as Content;
    const lines = describeAffix(aligned, { id: 1, kind: 'coat' }, { id: 'hot', value: 30 });
    expect(lines.map(({ text }) => text.match(/\d+/)?.[0])).toEqual(['30', '10']);
});
