import { expect, it } from 'vitest';
import { content } from '../../content/gameContent.ts';
import type { Content, SkillDef } from '../../sim/content.ts';
import { skillEffects } from '../render/three/skillEffects.ts';
import { checkCustomEffects, getCustomEffect } from './customEffects.ts';

const skill: SkillDef = {
    ...{ windup: 0, recovery: 0.1, moveFactor: 1, area: { range: 1, arc: 1 } },
    execute() {},
};
const game: Pick<Content, 'skills'> = content;
const { chasse, ...others } = game.skills;

it('has an effect for every skill of the game that has one of its own, and no others', () => {
    expect(() => checkCustomEffects(content)).not.toThrow();
    expect(Object.keys(skillEffects).length).toBeGreaterThan(0);
});

it('refuses a skill whose effect is missing, also if only a variant of it asks for one', () => {
    for (const vfx of [
        { cast: 'custom' as const },
        { trail: 'custom' as const },
        { variants: { late: { cast: 'custom' as const } } },
    ])
        expect(() =>
            checkCustomEffects({ skills: { ...game.skills, bare: { ...skill, vfx } } }),
        ).toThrow('bare');
    expect(() => getCustomEffect({ skills: { bare: skill } }, 'bare')).toThrow('bare');
});

it('refuses an effect that no skill asks for', () => {
    expect(() => checkCustomEffects({ skills: others })).toThrow('chasse');
    expect(() => checkCustomEffects({ skills: { ...others, chasse: skill } })).toThrow('chasse');
    expect(chasse?.vfx?.cast).toBe('custom');
});

it('gives variations of a skill the effect of the skill', () => {
    expect(getCustomEffect(content, 'pirouetteSword')).toBe(skillEffects['pirouette']);
});
