import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import type { ActorDef, Content } from '../../sim/content.ts';
import { getSkillDef } from '../../sim/content.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content as game } from '../gameContent.ts';
import { CAST_PACE, LONGEST_BASIC_WINDUP } from '../defineSkill.ts';
import { bite } from './bite.ts';

const target: ActorDef = {
    team: 'players',
    radius: 0.5,
    moveSpeed: 6,
    acceleration: 1000,
    maxHealth: 100,
    skills: [],
};
// The runt as it is, with numbers of its own.
const content: Content = {
    ...game,
    actors: { ...game.actors, target },
    skills: { ...game.skills, bite: { ...bite, windup: 0.15, values: { damage: 10 } } },
};

/** Bites someone who walks away at a share of full speed as soon as it rears up. */
async function biteAt(speed: number) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'target', { x: 0, y: 0 });
    const runt = spawnActor(world, content, 'runt', { x: 1.2, y: 0 });
    runt.facing = Math.PI;
    const step = (x: number) =>
        simulation.step(new Map([[hero.id, { move: { x, y: 0 }, aim: { x: 1, y: 0 } }]]));
    while (!runt.action) await step(0);
    for (let tick = 0; tick < 0.5 * 60; tick++) await step(-speed);
    return hero.health;
}

it('gets whoever walks away while they use a skill, but not whoever runs', async () => {
    expect(await biteAt(0)).toBeLessThan(95);
    expect(await biteAt(CAST_PACE)).toBeLessThan(95);
    expect(await biteAt(1.6)).toBe(100);
});

it('is one of the attacks without a warning, which only monsters that never hurt much have', () => {
    const attacks = Object.values(game.actors).flatMap(({ team, title, skills }) =>
        team === 'monsters'
            ? skills.map((name) => ({ title, skill: getSkillDef(game, name) }))
            : [],
    );
    const sudden = attacks.filter(({ skill }) => skill.vfx?.isSudden);
    expect(sudden.length).toBeGreaterThan(5);
    for (const { title, skill } of sudden) {
        expect(title).toBeUndefined();
        // What hurts nobody needs no warning at all.
        expect(skill.values?.damage ?? 0).toBeLessThanOrEqual(10);
    }
    // Nobody can walk out of a sudden attack, so nothing else may look like one.
    for (const { skill } of attacks)
        if (!skill.vfx?.isSudden && skill.values?.damage !== undefined)
            expect(skill.windup).toBeGreaterThan(LONGEST_BASIC_WINDUP);
});
