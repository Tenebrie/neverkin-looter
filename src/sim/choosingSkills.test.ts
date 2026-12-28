import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import { recordCharacter } from './savedGame.ts';
import { createSimulation } from './simulation.ts';
import { getSkillIn } from './skills.ts';
import { createWorld, spawnActor } from './world.ts';

const skill = {
    ...{ windup: 0.1, recovery: 0.1, moveFactor: 1, area: { range: 1, arc: 1 } },
    execute: () => {},
};
const basics = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 },
    respawnTime: 1,
};
const content = {
    actors: {
        hero: { ...basics, skills: ['jab', 'kick'], dodge: 'roll' },
        mage: { ...basics, skills: ['zap', 'burn'], dodge: 'blink' },
    },
    skills: { jab: skill, kick: skill, roll: skill, zap: skill, burn: skill, blink: skill },
    buffs: {},
    room: { halfSize: 20, obstacles: [], props: [], spawns: [] },
    levels: { start: 1, max: 1 },
} as unknown as Content;

const setUp = () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const input = { move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } };
    return { simulation, hero, input };
};
const swapped = { 0: 'kick', 1: 'jab', dodge: 'roll' };

it('takes a choice from someone alive', async () => {
    const { simulation, hero, input } = setUp();
    await simulation.step(new Map([[hero.id, { ...input, skillChoice: swapped }]]));
    expect(hero.chosenSkills).toEqual(swapped);
});

it('keeps a choice that was made while dead', async () => {
    const { simulation, hero, input } = setUp();
    hero.health = 0;
    hero.respawnIn = 30;
    await simulation.step(new Map([[hero.id, { ...input, skillChoice: swapped }]]));
    for (let i = 0; i < 60; i++) await simulation.step(new Map([[hero.id, input]]));
    expect(hero.health).toBeGreaterThan(0);
    expect(hero.chosenSkills).toEqual(swapped);
});

it('leaves a new class its skills when a choice for the last one comes late', async () => {
    const { simulation, hero, input } = setUp();
    simulation.changeKind(hero.id, 'mage', { anywhere: true });
    expect(getSkillIn(content, hero, 0)).toBe('zap');
    await simulation.step(new Map([[hero.id, { ...input, skillChoice: swapped }]]));
    expect(getSkillIn(content, hero, 0)).toBe('zap');
});

it('saves a chosen skill that this build does not have, as it does items', () => {
    const { simulation, hero } = setUp();
    const skills = { 0: 'kick', 1: 'fromAnotherBuild' };
    simulation.restore(hero, { experience: 0, skills, items: [], lootQueue: [] });
    expect(recordCharacter(content, hero).skills).toEqual(skills);
});
