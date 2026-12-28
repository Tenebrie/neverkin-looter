import { expect, it } from 'vitest';
import { createSmallFight } from '../../../tests/support/smallFight.ts';
import type { ActorDef, SkillDef } from '../../sim/content.ts';
import type { AttackShape } from './attackShapes.ts';
import { pierce, scatter, shot } from './attackShapes.ts';

/** Not a whole number of steps of a flight, as those that end before the range miss its last part. */
const RANGE = 7.3;
const toSkill = (shape: AttackShape): SkillDef => ({
    ...{ windup: 0, recovery: 0.1, moveFactor: 1, area: shape.area },
    execute: (ctx) => shape.strike(ctx, 1, { onStruck: () => undefined }),
});
const skills = {
    shot: toSkill(shot(RANGE)),
    pierce: toSkill(pierce(RANGE)),
    scatter: toSkill(scatter(RANGE, { wide: 0, degrees: 0 })),
};
const WIDTHS = { shot: 0.3, pierce: 0.3, scatter: 0.15 };
const RADIUS = 0.1;
const actors: Record<string, ActorDef> = {
    shooter: {
        ...{ team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 1000 },
        ...{ maxHealth: 100, skills: Object.keys(skills) },
    },
    post: {
        ...{ team: 'monsters', radius: RADIUS, moveSpeed: 0, acceleration: 1000 },
        ...{ maxHealth: 100, skills: [] },
    },
};

it.each(['shot', 'pierce', 'scatter'] as const)(
    'a %s hits up to the end of its range',
    async (skill) => {
        const tryAt = async (far: number) => {
            const { spawn, control, run } = createSmallFight({ actors, skills });
            const user = spawn('shooter', [0, 0]);
            const post = spawn('post', [far, 0]);
            const slot = Object.keys(skills).indexOf(skill);
            control(user, (tick) => ({ aim: { x: 9, y: 0 }, ...(tick === 0 && { skill: slot }) }));
            await run(0.8);
            return post.health < 100;
        };
        const reach = RANGE + WIDTHS[skill] + RADIUS;
        expect(await tryAt(reach - 0.03)).toBe(true);
        expect(await tryAt(reach + 0.03)).toBe(false);
    },
);
