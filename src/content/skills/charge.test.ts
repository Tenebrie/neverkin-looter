import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import type { ActorDef, Content } from '../../sim/content.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { giveBuff } from '../../sim/buffs.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content as game } from '../gameContent.ts';

const target: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 6, acceleration: 1000 },
    ...{ maxHealth: 1000, skills: [] },
};
const content: Content = { ...game, actors: { ...game.actors, target } };

/** A runt this far away from someone who walks like this. `watch` hears where it is after every tick. */
async function setOff(distance: number, seconds: number, move = { x: 0, y: 0 }, buff?: string) {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'target', { x: 0, y: 0 });
    const runt = spawnActor(world, content, 'runt', { x: distance, y: 0 });
    runt.facing = Math.PI;
    if (buff) giveBuff(content, runt, buff, hero.id);
    let charges = 0;
    let fastest = 0;
    let bittenAt: number | undefined;
    for (let tick = 0; tick < seconds * 60; tick++) {
        const [before, { x, y }] = [runt.action?.skill, { ...runt.position }];
        await simulation.step(new Map([[hero.id, { move, aim: { x: 1, y: 0 } }]]));
        if (runt.action?.skill === 'charge' && before !== 'charge') charges++;
        fastest = Math.max(fastest, Math.hypot(runt.position.x - x, runt.position.y - y) * 60);
        if (hero.health < 1000) bittenAt ??= tick / 60;
    }
    return { charges, fastest, bittenAt, runt };
}

it('gets to someone far away at once, stops there and bites', async () => {
    const { charges, fastest, bittenAt, runt } = await setOff(6, 1.3);
    expect(charges).toBe(1);
    expect(fastest).toBeGreaterThan(10);
    expect(bittenAt).toBeLessThan(1.3);
    // Rather than behind them.
    expect(runt.position.x).toBeGreaterThan(0.5);
});

it('is not for someone close, and a while apart for someone who keeps away', async () => {
    expect((await setOff(2, 1)).charges).toBe(0);
    expect((await setOff(6, 3.5, { x: -1, y: 0 })).charges).toBe(1);
    expect((await setOff(6, 6, { x: -0.6, y: 0 })).charges).toBe(2);
});

it('misses whoever steps aside', async () => {
    const { charges, bittenAt } = await setOff(7, 0.95, { x: 0, y: 1 });
    expect(charges).toBe(1);
    expect(bittenAt).toBeUndefined();
});

it('waits while it is held in place', async () => {
    expect((await setOff(6, 1, undefined, 'immobilized')).charges).toBe(0);
});
