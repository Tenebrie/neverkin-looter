import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getMoveFactor } from './actorStats.ts';
import { defineAffix } from './affixes.ts';
import type { ActorDef, Content } from './content.ts';
import { createSimulation } from './simulation.ts';
import { createWorld, spawnActor } from './world.ts';

const hero: ActorDef = {
    ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, skills: [] },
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
    room: { width: 60, height: 60 },
    presence: 8,
    actors: { hero, monster: { ...hero, team: 'monsters' } },
    skills: {},
    items: { gloves: { name: 'Gloves', icon: '', shape: ['#'], wornOn: 'hands' } },
    affixes: {
        social: defineAffix({
            ...{ name: 'Social', kind: 'prefix', family: 'social', rollsOn: {} },
            tiers: [{ level: 1, min: 1, max: 1 }],
            when: {
                text: '',
                holds: ({ isInGroup }) => isInGroup,
                stats: (value) => ({ movementSpeed: value / 100 }),
            },
        }),
    },
};

it('is a group while another living player is in it, which conditions of affixes go by', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const wearer = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const social = [{ id: 'social', value: 20 }];
    wearer.inventory = { bag: [], worn: { hands: { id: 1, kind: 'gloves', affixes: social } } };
    const factor = async () => {
        await simulation.step(new Map());
        return Number(getMoveFactor(content, wearer, 'now').toFixed(3));
    };
    expect(await factor()).toBe(1);
    spawnActor(world, content, 'monster', { x: 2, y: 0 });
    expect(await factor()).toBe(1);
    const friend = spawnActor(world, content, 'hero', { x: 8.4, y: 0 });
    expect(await factor()).toBe(1.2);
    friend.position.x = 8.6;
    expect(await factor()).toBe(1);
    friend.position.x = 3;
    expect(await factor()).toBe(1.2);
    friend.health = 0;
    expect(await factor()).toBe(1);
});
