import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import type { ActorDef, Content } from '../../sim/content.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content as game } from '../gameContent.ts';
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
    skills: { ...game.skills, bite: { ...bite, windup: 0.7, values: { damage: 10 } } },
};

async function biteAt(stepsAway: boolean) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'target', { x: 0, y: 0 });
    const runt = spawnActor(world, content, 'runt', { x: 1.2, y: 0 });
    runt.facing = Math.PI;
    const step = (move: { x: number; y: number }) =>
        simulation.step(new Map([[hero.id, { move, aim: { x: 1, y: 0 } }]]));
    // It rears up first, and only then bites.
    while (!runt.action) await step({ x: 0, y: 0 });
    const rearedAt = world.tick;
    while (world.tick - rearedAt < 0.3 * 60) await step({ x: 0, y: 0 });
    expect(hero.health).toBe(100);
    while (world.tick - rearedAt < 1.2 * 60) await step({ x: stepsAway ? -1 : 0, y: 0 });
    return hero.health;
}

it('gives a window while it rears up, to step out of reach', async () => {
    expect(await biteAt(false)).toBeLessThan(95);
    expect(await biteAt(true)).toBe(100);
});
