import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import { createSimulation } from './simulation.ts';
import { createWorld, spawnActor } from './world.ts';

it('goes on where it went when a world comes back that was saved before dodges had a heading', async () => {
    const content: Content = {
        room: { width: 60, height: 60 },
        actors: {
            hero: {
                ...{ team: 'players', radius: 0.5, acceleration: 1000, maxHealth: 100 },
                ...{ moveSpeed: 5, skills: [], dodge: 'roll' },
            },
        },
        skills: {
            roll: {
                ...{ windup: 0, recovery: 0.4, moveFactor: 1, aimBy: 'movement' },
                area: { range: 1, arc: 1 },
                carries: { by: 'dash', speed: () => 20, steering: { by: 'moving', speed: 3 } },
                execute() {},
            },
        },
    };
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    // As it was saved: rolling up, and turned that way, while the cursor is to the right.
    hero.facing = -Math.PI / 2;
    hero.action = { skill: 'roll', elapsed: 5, executed: true, aim: { x: 0, y: -1 } };
    await simulation.step(new Map([[hero.id, { move: { x: 0, y: -1 }, aim: { x: 9, y: 0 } }]]));
    expect(hero.velocity.y).toBeCloseTo(-20);
});
