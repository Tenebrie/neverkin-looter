import { describe, expect, it } from 'vitest';
import type { Content, SkillCategory } from '../sim/content.ts';
import { dropSkill, groupSkills } from './skillMenu.ts';

const choice = { 0: 'jab', 1: 'kick' };

it('places, swaps and takes out skills, by where they are let go', () => {
    expect(dropSkill(choice, { skill: 'yell' }, 1)).toEqual({ 0: 'jab', 1: 'yell' });
    expect(dropSkill(choice, { skill: 'jab', from: 0 }, 1)).toEqual({ 0: 'kick', 1: 'jab' });
    expect(dropSkill(choice, { skill: 'jab', from: 0 }, undefined)).toEqual({ 1: 'kick' });
    expect(dropSkill(choice, { skill: 'jab' }, undefined)).toEqual(choice);
});

describe('the groups of the list', () => {
    const make = (category: SkillCategory, isUnfinished?: true) => ({
        ...{ windup: 0, recovery: 0.1, moveFactor: 1, area: { range: 1, arc: 1 } },
        ...{ category, execute: () => {}, ...(isUnfinished && { isUnfinished }) },
    });
    const content = {
        actors: {},
        skills: {
            ...{ nap: make('utility', true), jab: make('basic'), kick: make('basic', true) },
            ...{ yell: make('support'), punch: make('basic'), roll: make('movement') },
        },
    } as unknown as Content;

    it('puts unfinished skills at the end, by category, and keeps the categories that are empty', () => {
        expect(groupSkills(content, Object.keys(content.skills))).toEqual([
            { group: 'basic', skills: ['jab', 'punch'] },
            { group: 'secondary', skills: [] },
            { group: 'offense', skills: [] },
            { group: 'support', skills: ['yell'] },
            { group: 'movement', skills: ['roll'] },
            { group: 'utility', skills: [] },
            { group: 'unfinished', skills: ['kick', 'nap'] },
        ]);
    });

    it('has no group for unfinished skills without any', () => {
        const groups = groupSkills(content, ['jab', 'yell']).map(({ group }) => group);
        expect(groups).not.toContain('unfinished');
    });
});
