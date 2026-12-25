import { expect, it } from 'vitest';
import type { ActorDef, Content, SkillDef } from '../sim/content.ts';
import { getOpenedSkills } from './levelBanner.ts';

const skill = (name: string): SkillDef => ({
    name,
    windup: 0,
    recovery: 0,
    moveFactor: 1,
    area: { range: 1, arc: 1 },
    execute() {},
});
const hero: ActorDef = {
    team: 'players',
    radius: 0.5,
    moveSpeed: 1,
    acceleration: 1,
    maxHealth: 10,
    skills: ['jab', 'kick', 'charge'],
    opensAt: { kick: 2, charge: 3 },
};
const content: Content = {
    room: { width: 1, height: 1 },
    actors: { hero },
    skills: { jab: skill('Jab'), kick: skill('Kick'), charge: skill('Charge') },
};

it('names the skills that a new level opened, with their keys', () => {
    const opened = (from: number, level: number) =>
        getOpenedSkills(content, { kind: 'hero' }, from, level).map(
            ({ key, name }) => `${key} ${name}`,
        );
    expect(opened(1, 2)).toEqual(['Q Kick']);
    expect(opened(1, 3)).toEqual(['Q Kick', 'E Charge']);
    expect(opened(3, 4)).toEqual([]);
    // In no slot, it is the key to where one puts it in one.
    const chosenSkills = { 0: 'jab', 4: 'kick' };
    const all = getOpenedSkills(content, { kind: 'hero', chosenSkills }, 1, 3);
    expect(all.map(({ key, name }) => `${key} ${name}`)).toEqual(['1 Kick', 'K Charge']);
});
