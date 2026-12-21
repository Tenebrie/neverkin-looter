import { expect, it } from 'vitest';
import type { Content, DamageTypeDef, SkillDef } from '../sim/content.ts';
import type { DamageType } from '../sim/stats.ts';
import { DAMAGE_TYPES } from '../sim/stats.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { getSkillMechanics, getSkillStats } from './skillBar.ts';

const skill: SkillDef = {
    windup: 0.1,
    recovery: 0.2,
    moveFactor: 1,
    area: { range: 1, arc: 1 },
    execute() {},
};

it('tooltips show the whole cast, and only the stats that apply', () => {
    expect(getSkillStats(skill)).toEqual([['Cast time', '0.3 s']]);
    expect(getSkillStats({ ...skill, windup: 0.4, moveFactor: 0.5, cooldown: 8 })).toEqual([
        ['Cast time', '0.6 s'],
        ['Takes effect at', '0.4 s'],
        ['Move speed during cast', '50%'],
        ['Cooldown', '8 s'],
    ]);
});

it('tooltips say what a skill grows with', () => {
    const both = {
        ...skill,
        scales: { damage: 'attack', burn: 'spell', other: 'attack' },
    } as const;
    expect(getSkillStats(both)[0]).toEqual(['Grows with', 'Attack damage and spell power']);
});

it('tooltips show times as fast as haste and tempo make them', () => {
    const slow = { ...skill, windup: 0.4, cooldown: 8 };
    expect(getSkillStats(slow, { speed: 2, cooldownRate: 4 })).toEqual([
        ['Cast time', '0.3 s'],
        ['Cooldown', '2 s'],
    ]);
});

it('tooltips name the damage types a skill deals, and what each leaves', () => {
    const theme = { hot: 0, main: 0, deep: 0 };
    const content: Content = {
        room: { width: 1, height: 1 },
        actors: {
            hero: {
                team: 'players',
                radius: 0.5,
                moveSpeed: 1,
                acceleration: 1,
                maxHealth: 10,
                types: { fire: 0.5, cold: 0.5 },
                skills: ['zap'],
            },
        },
        skills: { zap: { ...skill, scales: { damage: 'spell' } } },
        buffs: { burning: { name: 'Burning', description: 'Hot.' } },
        damageTypes: Object.fromEntries(
            DAMAGE_TYPES.map((type) => [
                type,
                { name: type, theme, ...(type === 'fire' && { ailment: 'burning' }) },
            ]),
        ) as Record<DamageType, DamageTypeDef>,
    };
    const hero = spawnActor(createWorld(1), content, 'hero', { x: 0, y: 0 });
    expect(getSkillMechanics(content, hero, 'zap')).toEqual({
        deals: 'fire 50% · cold 50%',
        leaves: [{ name: 'Burning', description: 'Hot.' }],
    });
});
