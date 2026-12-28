import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { SimEvent } from '../sim/events.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

it.each([
    ['flarePistol', 'ashSpear', 'aerialSlamHandgun'],
    ['ashSpear', 'flarePistol', 'aerialSlam'],
])('does not finish a skill begun with %s once %s replaced it', async (from, to, skill) => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const player = spawnActor(world, content, 'warden', { x: 0, y: 0 }, { body: 'cervitaur' });
    const wear = (kind: string, id: number) => {
        const item = { id, kind };
        const isBoth = kind === 'ashSpear';
        player.inventory = {
            bag: [],
            worn: { mainHand: item, ...(isBoth && { offHand: item }) },
        };
    };
    wear(from, 900);
    spawnActor(world, content, 'targetDummy', { x: 2, y: 0 });
    const events: SimEvent[] = [];
    for (let tick = 0; tick < 60; tick++) {
        const input = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 } };
        const asked = tick === 0 ? { ...input, skill: 0 as const } : input;
        events.push(...(await simulation.step(new Map([[player.id, asked]]))));
        if (tick === 0) {
            expect(player.action).toMatchObject({ skill, executed: false });
            wear(to, 901);
        }
    }
    const used = events.flatMap((event) =>
        event.type === 'skill' && event.actor === player.id ? [event.skill] : [],
    );
    const dealt = events.flatMap((event) => (event.type === 'hit' ? [event.amount] : []));
    expect({ used, dealt }).toEqual({ used: [], dealt: [] });
});
