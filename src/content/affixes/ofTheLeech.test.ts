import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import type { ActorDef, Content } from '../../sim/api.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { ofTheLeech } from './ofTheLeech.ts';

const hero: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 1000 },
    skills: ['slash'],
    body: {
        slots: [
            {
                ...{ name: 'hands', label: 'Hands', takes: 'hands' },
                ...{ at: { x: 0, y: 0 }, size: { width: 1, height: 1 } },
            },
        ],
        size: { width: 1, height: 1 },
    },
};
const content: Content = {
    room: { width: 20, height: 20 },
    actors: {
        hero,
        healer: { ...hero, stats: { healingPower: 100 } },
        dummy: { ...hero, team: 'monsters', maxHealth: 1e6, skills: [] },
    },
    skills: {
        slash: {
            ...{ windup: 0, recovery: 0.1, moveFactor: 0 },
            area: { range: 3, arc: Math.PI * 2 },
            execute(ctx) {
                for (const target of ctx.targets()) void ctx.damage(target, 100_000);
            },
        },
    },
    items: { gloves: { name: 'Gloves', icon: '', shape: ['#'], wornOn: 'hands' } },
    affixes: { ofTheLeech },
};

it.each(['hero', 'healer'])(
    'restores at most a tenth of maximum health a second, as a %s',
    async (kind) => {
        const world = createWorld(1);
        const simulation = createSimulation(content, world, strictHost);
        const one = spawnActor(world, content, kind, { x: 0, y: 0 });
        one.health = 100;
        one.inventory = {
            bag: [],
            worn: { hands: { id: 9, kind: 'gloves', affixes: [{ id: 'ofTheLeech', value: 3 }] } },
        };
        spawnActor(world, content, 'dummy', { x: 1.5, y: 0 });
        const input = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 } };
        await simulation.step(new Map([[one.id, { ...input, skill: 0 as const }]]));
        expect(one.health).toBe(200);
    },
);
