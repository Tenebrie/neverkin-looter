import { expect, it } from 'vitest';
import type { Content } from './content.ts';
import {
    clearSlot,
    fitSkillChoice,
    getSkillChoice,
    listChoosableSkills,
    placeSkill,
} from './skillChoice.ts';
import { getSkillIn } from './skills.ts';

const basics = { windup: 0, recovery: 0.1, moveFactor: 1, area: { range: 1, arc: 1 } };
const skill = { ...basics, execute: () => {} };
const content = {
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10 },
            skills: ['jab', 'kick', 'yell', 'dig', 'nap', 'hum'],
            secondary: 'throw',
            dodge: 'roll',
        },
    },
    skills: {
        ...{ jab: skill, kick: skill, yell: skill, dig: skill, nap: skill, hum: skill },
        ...{ throw: skill, roll: skill },
    },
} as unknown as Content;
const hero = { kind: 'hero' };

it('starts with what the class lists, as far as there are slots', () => {
    const choice = getSkillChoice(content, hero);
    expect(choice).toEqual({
        ...{ 0: 'jab', 1: 'kick', 2: 'yell', 3: 'dig', 4: 'nap' },
        ...{ secondary: 'throw', dodge: 'roll' },
    });
    expect(listChoosableSkills(content, hero)).toHaveLength(8);
    expect(getSkillIn(content, hero, 'secondary')).toBe('throw');
});

it('puts a skill from the list in place of another, and swaps two that have slots', () => {
    const start = getSkillChoice(content, hero);
    const replaced = placeSkill(start, 'hum', 0);
    expect(replaced[0]).toBe('hum');
    expect(Object.values(replaced)).not.toContain('jab');
    const swapped = placeSkill(start, 'jab', 'dodge');
    expect(swapped).toMatchObject({ 0: 'roll', dodge: 'jab' });
    expect(placeSkill(start, 'jab', 0)).toEqual(start);
    expect(placeSkill(clearSlot(start, 1), 'jab', 1)).not.toHaveProperty('0');
});

it('keeps only what someone can have, and each skill once', () => {
    const chosenSkills = fitSkillChoice(content, hero, {
        ...{ 0: 'hum', 1: 'hum', 2: 'fly', 9: 'kick', recall: 'nap', constructor: 'dig' },
    });
    expect(chosenSkills).toEqual({ 0: 'hum' });
    const changed = { ...hero, chosenSkills };
    expect(getSkillIn(content, changed, 0)).toBe('hum');
    // An emptied slot stays empty, also the dodge.
    expect(getSkillIn(content, changed, 'dodge')).toBeUndefined();
});
