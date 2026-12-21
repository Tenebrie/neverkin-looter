import { expect, it } from 'vitest';
import type { SkillDef } from '../sim/content.ts';
import { getSkillStats } from './skillBar.ts';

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
