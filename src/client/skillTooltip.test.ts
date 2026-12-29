import { expect, it } from 'vitest';
import type { Content, SkillDef } from '../sim/content.ts';
import { getSkillDef } from '../sim/content.ts';
import { content as gameContent } from '../content/gameContent.ts';
import { listChoosableSkills } from '../sim/skillChoice.ts';
import { getVariations } from '../sim/skillVariations.ts';
import { getGrowth } from '../sim/stats.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import {
    describeNeeds,
    describeSkillState,
    formatShare,
    getSkillStats,
    getSkillText,
    getSkillTurns,
} from './skillTooltip.ts';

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
    const getWalk = (moveFactor: number) => moveFactor;
    expect(getSkillStats(slow, { speed: 2, cooldownRate: 4, getWalk })).toEqual([
        ['Cast time', '0.3 s'],
        ['Cooldown', '2 s'],
    ]);
});

it('tooltips show each value that grows with what it comes to now and its share of the power', () => {
    const zap: SkillDef = {
        ...skill,
        description: ({ damage, burn, radius }) =>
            `Zap for ${damage}, then burn for ${burn} within ${radius} m.`,
    };
    expect(
        getSkillText(
            zap,
            { damage: 12, burn: 7, radius: 3 },
            { damage: [{ share: 1.1, power: 'attack' }], burn: [{ share: 0.8, power: 'spell' }] },
        ),
    ).toEqual([
        'Zap for ',
        { value: 12, growth: [{ share: 1.1, power: 'attack' }] },
        ', then burn for ',
        { value: 7, growth: [{ share: 0.8, power: 'spell' }] },
        ' within 3 m.',
    ]);
    expect(formatShare(1.1)).toBe('110%');
    expect(formatShare(2.25)).toBe('225%');
});

it('tooltips show values worked out from one that grows as plain numbers', () => {
    const twice: SkillDef = {
        ...skill,
        description: ({ damage }) => `Hit for ${damage}, then ${(damage ?? 0) * 2}.`,
    };
    expect(
        getSkillText(twice, { damage: 6 }, { damage: [{ share: 0.5, power: 'spell' }] }),
    ).toEqual(['Hit for ', { value: 6, growth: [{ share: 0.5, power: 'spell' }] }, ', then 12.']);
});

it('tooltips leave out the decimals of large values, whatever they grow by', () => {
    const content = {
        room: { width: 10, height: 10 },
        skills: {
            root: {
                ...skill,
                values: { bleed: 0, sap: 0 },
                adds: { bleed: { attack: 3.5 }, sap: { attack: 0.52 } },
            },
        },
        actors: {
            hero: {
                ...{ team: 'players', maxHealth: 100, radius: 0.4, moveSpeed: 5, skills: [] },
                stats: { attackDamage: 10.5 },
            },
        },
    } as unknown as Content;
    const hero = spawnActor(createWorld(), content, 'hero', { x: 0, y: 0 });
    expect(getSkillTurns(content, hero, 'root')[0]?.values).toMatchObject({ bleed: 37, sap: 5.5 });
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
        weaponKinds: {
            axe: { name: 'axe', strikes: 'blade' },
            tarotDeck: { name: 'tarot deck', strikes: 'blade' },
        },
    };
    expect(describeNeeds(content, 'shoot')).toBe('Needs a ranged weapon');
    expect(describeNeeds(content, 'chop')).toBe('Needs an axe or a tarot deck');
});

const classSkills = [
    ...new Set(
        Object.entries(gameContent.classes).flatMap(([kind, { bodies }]) =>
            bodies
                .flatMap((body) => listChoosableSkills(gameContent, { kind, body }))
                .flatMap((name) => getVariations(gameContent, name)),
        ),
    ),
];

it('every skill of every class shows the scaling of each value that grows', () => {
    const player = spawnActor(createWorld(1), gameContent, 'warden', { x: 0, y: 0 });
    for (const name of classSkills) {
        const def = getSkillDef(gameContent, name);
        if (!def.description) continue;
        const growth = getGrowth(gameContent, player, name);
        const shown = getSkillText(def, def.values ?? {}, growth)
            .flatMap((part) => (typeof part === 'string' ? [] : part.growth))
            .map(({ power, share }) => `${power} ${share}`);
        const grown = Object.values(growth)
            .flat()
            .map(({ power, share }) => `${power} ${share}`);
        expect(shown.toSorted(), name).toEqual(grown.toSorted());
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

it('what texts depend on follows what someone wears, their buffs and their level', () => {
    const content: Content = {
        room: { width: 10, height: 10 },
        skills: {},
        actors: {
            hero: { team: 'players', maxHealth: 100, radius: 0.4, moveSpeed: 5, skills: [] },
        },
        buffs: { strong: { duration: 5, stats: { attackDamage: 3 } } },
        levels: { thresholds: [100] },
    } as unknown as Content;
    const hero = spawnActor(createWorld(), content, 'hero', { x: 0, y: 0 });
    const states = [
        hero,
        { ...hero, experience: 100 },
        { ...hero, buffs: { strong: { stacks: 1, until: 100 } } },
        { ...hero, inventory: { ...hero.inventory, worn: {} } },
    ].map((one) => describeSkillState(content, one as typeof hero));
    expect(new Set(states).size).toBe(3);
    expect(describeSkillState(content, hero)).toBe(states[0]);
});
