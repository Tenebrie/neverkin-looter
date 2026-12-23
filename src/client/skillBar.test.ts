import { expect, it } from 'vitest';
import type { Content, SkillDef } from '../sim/content.ts';
import { getSkillDef } from '../sim/content.ts';
import { content as gameContent } from '../content/gameContent.ts';
import { getVariations } from '../sim/skills.ts';
import { describeNeeds, formatShare, getSkillStats, getSkillText } from './skillBar.ts';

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

it('tooltips show times as fast as haste and tempo make them', () => {
    const slow = { ...skill, windup: 0.4, cooldown: 8 };
    expect(getSkillStats(slow, { speed: 2, cooldownRate: 4 })).toEqual([
        ['Cast time', '0.3 s'],
        ['Cooldown', '2 s'],
    ]);
});

it('tooltips show each value that grows with what it comes to now and its share of the power', () => {
    const zap: SkillDef = {
        ...skill,
        description: ({ damage, burn, radius }) =>
            `Zap for ${damage}, then burn for ${burn} within ${radius} m.`,
        scales: { damage: 'attack', burn: 'spell' },
        values: { damage: 1.1, burn: 0.8, radius: 3 },
    };
    expect(getSkillText(zap, { damage: 12, burn: 7, radius: 3 })).toEqual([
        'Zap for ',
        { value: 12, share: 1.1, power: 'attack' },
        ', then burn for ',
        { value: 7, share: 0.8, power: 'spell' },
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
        { value: 6, share: 0.5, power: 'spell' },
        ', then 12.',
    ]);
});

it('tooltips say which weapon a skill needs, or any of its variations', () => {
    const content: Content = {
        room: { width: 1, height: 1 },
        actors: {},
        skills: {
            shoot: { ...skill, needs: 'ranged' },
            chop: { ...skill, needs: 'axe', variations: ['deal', 'cut'] },
            deal: { ...skill, needs: 'tarotDeck' },
            cut: { ...skill, needs: 'axe' },
        },
        weaponKinds: { axe: 'axe', tarotDeck: 'tarot deck' },
    };
    expect(describeNeeds(content, 'shoot')).toBe('Needs a ranged weapon');
    expect(describeNeeds(content, 'chop')).toBe('Needs an axe or a tarot deck');
});

const classSkills = [
    ...new Set(
        Object.values(gameContent.classes).flatMap(({ skills: own, secondary, dodge }) => {
            return [...own, secondary, dodge]
                .filter((name) => name !== undefined)
                .flatMap((name) => getVariations(gameContent, name) as (typeof name)[]);
        }),
    ),
];

it('every skill of every class shows the scaling of each value it scales', () => {
    for (const name of classSkills) {
        const def = getSkillDef(gameContent, name);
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

it('every skill of a class that always deals one type says so, as its tooltip has no line for that', () => {
    for (const name of classSkills) {
        const def = getSkillDef(gameContent, name);
        if (!def.damageType) continue;
        const type = gameContent.damageTypes[def.damageType].name.toLowerCase();
        expect(def.description?.(def.values ?? {}).toLowerCase(), name).toContain(type);
    }
});
