import { expect, it } from 'vitest';
import { dropSkill } from './skillMenu.ts';

const choice = { 0: 'jab', 1: 'kick' };

it('places, swaps and takes out skills, by where they are let go', () => {
    expect(dropSkill(choice, { skill: 'yell' }, 1)).toEqual({ 0: 'jab', 1: 'yell' });
    expect(dropSkill(choice, { skill: 'jab', from: 0 }, 1)).toEqual({ 0: 'kick', 1: 'jab' });
    expect(dropSkill(choice, { skill: 'jab', from: 0 }, undefined)).toEqual({ 1: 'kick' });
    expect(dropSkill(choice, { skill: 'jab' }, undefined)).toEqual(choice);
});
