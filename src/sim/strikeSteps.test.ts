import { describe, expect, it } from 'vitest';
import { createSmallFight } from '../../tests/support/smallFight.ts';
import type { ActorDef, SkillDef } from './content.ts';
import type { StepRules } from './strikeSteps.ts';
import type { ActorInput } from './world.ts';

const strike = (more: Partial<SkillDef>): SkillDef => ({
    ...{ windup: 0.2, recovery: 0.3, moveFactor: 0, area: { range: 2, arc: 1 }, followsAim: true },
    ...more,
    execute() {},
});
const skills: Record<string, SkillDef> = {
    light: strike({ attack: 'light', steps: 'in' }),
    heavy: strike({ attack: 'heavy', steps: 'in' }),
    shot: strike({ attack: 'light', steps: 'back' }),
    heavyShot: strike({ attack: 'heavy', steps: 'back' }),
};
const fighter: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 100 },
    ...{ maxHealth: 100, skills: Object.keys(skills) },
};
const RULES: StepRules = {
    ...{ light: 0.4, heavy: 0.8, walking: 1 },
    ...{ lightBack: 0.3, heavyBack: 0.6 },
};

/** Attacks once towards +x, and returns where that takes them. Nobody can walk during the attack. */
async function attack(
    skill: string,
    {
        aim = 9,
        move = { x: 0, y: 0 },
        haste = 0,
        ...rules
    }: Partial<StepRules & Pick<ActorInput, 'move'>> & { aim?: number; haste?: number } = {},
) {
    const quick = { ...fighter, stats: { haste } };
    const fight = createSmallFight({ actors: { fighter: quick }, skills });
    fight.world.handling = { step: { ...RULES, ...rules } };
    const user = fight.spawn('fighter', [0, 0]);
    fight.control(user, (tick) => ({
        ...{ move: tick < 24 ? move : { x: 0, y: 0 }, aim: { x: aim, y: 0 } },
        ...(tick === 0 && { skill: Object.keys(skills).indexOf(skill) }),
    }));
    await fight.run(0.45);
    return user.position;
}

describe('a step into a blow', () => {
    it.each([
        ['light', 0, RULES.light],
        ['heavy', 0, RULES.heavy],
        ['heavy', 70, RULES.heavy],
        ['shot', 0, -RULES.lightBack],
        ['heavyShot', 70, -RULES.heavyBack],
    ])('of a %s attack with %i haste is always as long', async (skill, haste, metres) => {
        const { x, y } = await attack(skill, { haste });
        expect(x).toBeCloseTo(metres, 1);
        expect(y).toBeCloseTo(0);
    });

    it('ends short of whoever is aimed at', async () => {
        expect((await attack('heavy', { aim: 1 })).x).toBeCloseTo(0);
        const { x } = await attack('heavy', { aim: 1.7 });
        expect(x).toBeGreaterThan(0.1);
        expect(x).toBeLessThan(0.45);
    });

    it('goes where they walk, or towards their aim, as the rules say', async () => {
        const move = { x: 0, y: 1 };
        const walks = await attack('heavy', { move });
        expect(walks.x).toBeCloseTo(0);
        expect(walks.y).toBeCloseTo(RULES.heavy, 1);
        const aims = await attack('heavy', { move, walking: 0 });
        expect(aims.x).toBeCloseTo(RULES.heavy, 1);
        expect(aims.y).toBeCloseTo(0);
    });

    it('isn’t taken back from a shot by whoever walks', async () => {
        const { x } = await attack('heavyShot', { move: { x: 0, y: 1 } });
        expect(x).toBeCloseTo(0);
    });
});
