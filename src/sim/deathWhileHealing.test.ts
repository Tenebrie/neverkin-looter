import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { asItIs } from './healing.ts';
import { giveBuff } from './buffs.ts';
import type { Content } from './content.ts';
import { createSimulation } from './simulation.ts';
import { createWorld, spawnActor } from './world.ts';

const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 60, maxHealth: 100 },
            ...{ skills: [], respawnTime: 1 },
        },
    },
    buffs: { burning: { seconds: 5, wear: 100 }, mending: { seconds: 5 } },
    skills: {},
};

it('leaves nothing on someone who dies of a condition while they are being healed', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    hero.health = 5;
    giveBuff(content, hero, 'burning', hero.id);
    giveBuff(content, hero, 'mending', hero.id, { healing: asItIs(50) });
    for (let tick = 0; tick < 30 && hero.health > 0; tick++) await simulation.step(new Map());
    expect(hero.health).toBe(0);
    expect(Object.keys(hero.buffs)).toEqual([]);
});
