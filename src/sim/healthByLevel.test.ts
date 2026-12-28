import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { getMaxHealth } from './actorStats.ts';
import type { ActorDef, Content } from './content.ts';
import { createSimulation } from './simulation.ts';
import { getBodyHealth } from './stats.ts';
import { createWorld, spawnActor } from './world.ts';

const body = { radius: 0.5, moveSpeed: 1, acceleration: 1, skills: [] };
const slot = {
    ...{ name: 'chest', label: 'Chest', takes: 'chest' },
    ...{ at: { x: 0, y: 0 }, size: { width: 1, height: 1 } },
};
const hero: ActorDef = {
    ...{ ...body, team: 'players', maxHealth: 40 },
    body: { slots: [slot], size: { width: 1, height: 1 } },
    wears: ['vest'],
};
const content: Content = {
    room: { width: 10, height: 10 },
    actors: { hero, mob: { ...body, team: 'monsters', maxHealth: 40 } },
    buffs: { large: { healthFactor: 2 } },
    items: {
        vest: { name: 'Vest', icon: '', wornOn: 'chest', shape: ['#'], stats: { health: 5 } },
    },
    skills: {},
    levels: {
        ...{ thresholds: [10, 20], worth: { ordinary: 1, ranks: {} } },
        health: (level) => level,
    },
};

function setup() {
    const world = createWorld(1);
    const { interventions } = createSimulation(content, world, strictHost);
    const player = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    const gain = (amount: number) => {
        interventions.giveExperience(player, amount);
        return { health: player.health, most: getMaxHealth(content, player) };
    };
    return { world, player, gain };
}

it('grows with the level of a player, by what their body has and not by their items', () => {
    const { player, gain } = setup();
    expect(player.health).toBe(45);
    // Whoever rises is well again.
    player.health = 3;
    expect(gain(10)).toEqual({ health: 85, most: 85 });
    expect(getBodyHealth(content, player)).toBe(80);
    expect(getBodyHealth(content, player, 3)).toBe(120);
    player.buffs = { large: { stacks: 1, ticksLeft: 1, source: 0 } };
    expect(getMaxHealth(content, player)).toBe(170);
});

it('goes back with the level, for whoever loses one', () => {
    const { gain } = setup();
    gain(20);
    expect(gain(-15)).toEqual({ health: 45, most: 45 });
});

it('leaves monsters as they are', () => {
    const { world } = setup();
    const mob = spawnActor(world, content, 'mob', { x: 3, y: 0 });
    expect(getMaxHealth(content, mob)).toBe(40);
});
