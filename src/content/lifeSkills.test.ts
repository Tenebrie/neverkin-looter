import { describe, expect, it } from 'vitest';
import { skills, useSkill } from '../../tests/support/skillBesideAlly.ts';

describe.each(Object.keys(skills))('%s', (skill) => {
    it.each([true, false])('does nothing harmful to an ally, aimed at them: %s', async (atAlly) => {
        const before = await useSkill(skill, { cold: 1 }, atAlly);
        for (const types of [{ cold: 0.5, life: 0.5 }, { life: 1 }]) {
            const with_ = await useSkill(skill, types, atAlly);
            expect(with_.wasHit).toBe(false);
            expect(with_.hasMoved).toBe(before.hasMoved);
            expect(with_.least).toBe(before.least);
            expect(with_.enemiesHealed).toBe(false);
            const added = [...with_.buffs].filter((name) => !before.buffs.has(name));
            expect(added.filter((name) => name !== 'regeneration')).toEqual([]);
        }
        expect([before.wasHit, before.heals]).toEqual([false, 0]);
    });
});
