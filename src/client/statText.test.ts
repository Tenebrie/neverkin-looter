import { expect, it } from 'vitest';
import type { Content } from '../sim/content.ts';
import type { WeaponDef } from '../sim/weapons.ts';
import { listBaseStats } from './statText.ts';

const content: Content = { room: { width: 1, height: 1 }, actors: {}, skills: {} };

it('makes damage the main stat of a weapon, with its speed also at 100%', () => {
    const attackDamage = { name: 'Attack Damage', label: 'Attack Damage', value: '3–6.5' };
    const speed = { name: 'Attack Speed', label: 'Attack Speed', value: '100%' };
    const weapon: WeaponDef = {
        ...{ kind: 'club', fights: 'melee', power: 'attack' },
        damage: { min: 3, max: 6.52 },
    };
    expect(listBaseStats(content, { weapon })).toEqual({
        main: attackDamage,
        second: speed,
        others: [],
    });
    const heavy = listBaseStats(content, {
        weapon: { ...weapon, speed: 0.85 },
        stats: { armor: 2 },
    });
    expect(heavy.main).toEqual(attackDamage);
    expect(heavy.second?.value).toBe('85%');
    expect(heavy.others).toEqual([{ name: 'Armor', label: 'Armor', value: '2' }]);
});

it('goes by a fixed order for the main stat, the second and the others, however the item lists them', () => {
    const stats = { fortitude: 0.25, coldResistance: 20, fireResistance: 60, health: 5, armor: 4 };
    const { main, second, others } = listBaseStats(content, { stats });
    expect(main).toEqual({ name: 'Armor', label: 'Armor', value: '4' });
    expect(second).toEqual({ name: 'Health', label: 'Health', value: '5' });
    expect(others).toEqual([
        { name: 'Fortitude', label: 'Fortitude', value: '25%' },
        // By the type alone, as its icon says the rest.
        { name: 'fire Resistance', label: 'fire', value: '60%' },
        { name: 'cold Resistance', label: 'cold', value: '20%' },
    ]);
});

it('has no main stat without any, and leaves out zeroes', () => {
    expect(listBaseStats(content, {})).toEqual({ others: [] });
    expect(listBaseStats(content, { stats: { armor: 0 } })).toEqual({ others: [] });
});
