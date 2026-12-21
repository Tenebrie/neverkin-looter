import { expect, it } from 'vitest';
import type { Content, DamageTypeDef, SkillDef } from '../sim/content.ts';
import type { DamageType } from '../sim/stats.ts';
import { DAMAGE_TYPES } from '../sim/stats.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content as gameContent } from '../content/gameContent.ts';
import { formatShare, getSkillDeals, getSkillStats, getSkillText } from './skillBar.ts';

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

it('tooltips name the damage types a skill deals, and leave what they leave to them', () => {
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
    expect(getSkillDeals(content, hero, 'zap')).toBe('fire 50% · cold 50%');
});

it('tooltips show each value that grows with what it comes to now and its share of the lane', () => {
    const zap: SkillDef = {
        ...skill,
        description: ({ damage, burn, radius }) =>
            `Zap for ${damage}, then burn for ${burn} within ${radius} m.`,
        scales: { damage: 'attack', burn: 'spell' },
        values: { damage: 1.1, burn: 0.8, radius: 3 },
    };
    expect(getSkillText(zap, { damage: 12, burn: 7, radius: 3 })).toEqual([
        'Zap for ',
        { value: 12, share: 1.1, lane: 'attack' },
        ', then burn for ',
        { value: 7, share: 0.8, lane: 'spell' },
        ' within 3 m.',
    ]);
    expect(formatShare(1.1)).toBe('110%');
    expect(formatShare(2.25)).toBe('225%');
});

it('tooltips show values worked out from one that grows as plain numbers', () => {
    const twice: SkillDef = {
        ...skill,
        description: ({ damage }) => `Hit for ${damage}, then ${(damage ?? 0) * 2}.`,
        scales: { damage: 'spell' },
        values: { damage: 0.5 },
    };
    expect(getSkillText(twice, { damage: 6 })).toEqual([
        'Hit for ',
        { value: 6, share: 0.5, lane: 'spell' },
        ', then 12.',
    ]);
});

it('every skill of every class shows the scaling of each value it scales', () => {
    const skills = (gameContent.classes ?? []).flatMap((kind) => {
        const { skills: own, secondary, dodge } = gameContent.actors[kind];
        return [...own, secondary, dodge].filter((name) => name !== undefined);
    });
    for (const name of new Set(skills)) {
        const def: SkillDef = gameContent.skills[name];
        if (!def.description || !def.scales) continue;
        const shown = getSkillText(def, def.values ?? {})
            .flatMap((part) => (typeof part === 'string' ? [] : [part.share]))
            .sort();
        const scaled = Object.keys(def.scales)
            .map((value) => def.values?.[value] ?? 0)
            .sort();
        expect(shown, name).toEqual(scaled);
    }
});
