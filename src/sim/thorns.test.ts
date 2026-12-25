import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ActorDef, Content } from './content.ts';
import type { SimEvent } from './events.ts';
import { createSimulation } from './simulation.ts';
import { createWorld, spawnActor } from './world.ts';

const base: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 100 },
    ...{ skills: ['poke'], stats: { thorns: 5 } },
};
const content = (health: number): Content => ({
    room: { width: 40, height: 40 },
    actors: {
        hero: { ...base, maxHealth: health },
        hedgehog: { ...base, team: 'monsters', maxHealth: health },
    },
    skills: {
        poke: {
            ...{ windup: 0, recovery: 0.1, moveFactor: 0, area: { range: 3, arc: Math.PI * 2 } },
            execute(ctx) {
                for (const target of ctx.targets()) void ctx.damage(target, 1);
            },
        },
    },
});

it.each([100, 1e6])('thorns do not answer thorns, with %s health', async (health) => {
    const world = createWorld(1);
    const errors: unknown[] = [];
    const host = { ...strictHost, onError: (error: unknown) => errors.push(error) };
    const simulation = createSimulation(content(health), world, host);
    const hero = spawnActor(world, content(health), 'hero', { x: 0, y: 0 });
    const hedgehog = spawnActor(world, content(health), 'hedgehog', { x: 2, y: 0 });
    const input = { move: { x: 0, y: 0 }, aim: { x: 2, y: 0 }, skill: 0 };
    const events: SimEvent[] = await simulation.step(new Map([[hero.id, input]]));
    expect(errors).toEqual([]);
    expect(events.filter(({ type }) => type === 'hit')).toHaveLength(2);
    expect([hero.health, hedgehog.health]).toEqual([health - 5, health - 1]);
});
