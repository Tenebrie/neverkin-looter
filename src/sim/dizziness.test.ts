import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import { createSimulation } from './simulation.ts';
import { createWorld, spawnActor } from './world.ts';

const content: Content = {
    room: { width: 10, height: 10 },
    actors: {
        top: {
            team: 'players',
            radius: 0.5,
            moveSpeed: 1,
            acceleration: 1,
            maxHealth: 10,
            skills: [],
            dizzyFrom: 'dizzy',
        },
    },
    skills: {},
    buffs: { dizzy: { seconds: 2, stuns: true } },
};

/** Whether it gets dizzy within this many seconds, aiming where this says at each of them. */
async function spin(seconds: number, angleAt: (second: number) => number) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const actor = spawnActor(world, content, 'top', { x: 0, y: 0 });
    for (let tick = 0; tick < seconds * 60; tick++) {
        const angle = angleAt(tick / 60);
        const aim = { x: Math.cos(angle) * 5, y: Math.sin(angle) * 5 };
        await simulation.step(new Map([[actor.id, { move: { x: 0, y: 0 }, aim }]]));
        if ('dizzy' in actor.buffs) return true;
    }
    return false;
}

const ROUND = Math.PI * 2;

it('comes from turning quickly one way for a few seconds, either way', async () => {
    expect(await spin(4, (second) => second * 2 * ROUND)).toBe(true);
    expect(await spin(4, (second) => -second * 2 * ROUND)).toBe(true);
    expect(await spin(1.5, (second) => second * 2 * ROUND)).toBe(false);
});

it('never comes from turning as in a fight', async () => {
    // Around an enemy, and back and forth between two of them.
    expect(await spin(20, (second) => second * 0.8 * ROUND)).toBe(false);
    expect(await spin(20, (second) => Math.sin(second * 9) * 3)).toBe(false);
});
