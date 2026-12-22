import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { giveBuff } from '../sim/buffs.ts';
import type { ActorDef, Content } from '../sim/content.ts';
import { createSimulation } from '../sim/simulation.ts';
import { chase } from '../sim/ai.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { conga } from './congaLine.ts';

const body: ActorDef = {
    ...{ team: 'monsters', radius: 0.4, moveSpeed: 5, acceleration: 100, maxHealth: 10 },
    skills: ['bite'],
};
const content: Content = {
    room: { width: 80, height: 80 },
    actors: {
        hero: { ...body, team: 'players', skills: [], moveSpeed: 6 },
        rat: { ...body, think: chase },
    },
    buffs: { conga },
    skills: {
        bite: {
            ...{ windup: 0.1, recovery: 0.1, moveFactor: 0, area: { range: 1, arc: Math.PI } },
            execute(ctx) {
                for (const target of ctx.targets()) ctx.damage(target, 1);
            },
        },
    },
};

async function danceEast(seconds: number) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const rats = [2, 3, 4, 5].map((y) => spawnActor(world, content, 'rat', { x: 0, y }));
    for (const rat of rats) giveBuff(content, rat, 'conga', hero.id);
    const run = async (time: number, x: number) => {
        for (let tick = 0; tick < time * 60; tick++)
            await simulation.step(
                new Map([[hero.id, { move: { x, y: 0 }, aim: { x: 100, y: 0 } }]]),
            );
    };
    await run(seconds, 1);
    return { hero, rats, run };
}

it('makes a line behind whoever started it, which harms nobody', async () => {
    const { hero, rats } = await danceEast(5);
    const places = [hero, ...rats].map(({ position }) => position.x);
    expect(places).toEqual(places.toSorted((a, b) => b - a));
    for (const [index, x] of places.slice(1).entries()) {
        const gap = (places[index] ?? 0) - x;
        expect(gap).toBeGreaterThan(0.7);
        expect(gap).toBeLessThan(3);
    }
    expect(hero.health).toBe(10);
});

it('closes up when someone leaves it, and turns on them once the music stops', async () => {
    const { hero, rats, run } = await danceEast(4);
    const [first, second] = rats;
    if (!first || !second) throw new Error('No rats');
    first.health = 0;
    await run(2, 0);
    const between = Math.hypot(
        hero.position.x - second.position.x,
        hero.position.y - second.position.y,
    );
    expect(between).toBeLessThan(2);
    expect(hero.health).toBe(10);
    for (const rat of rats) rat.buffs = {};
    await run(2, 0);
    expect(hero.health).toBeLessThan(10);
});
