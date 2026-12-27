import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { Content } from './content.ts';
import { createSimulation } from './simulation.ts';
import { createWorld, spawnActor } from './world.ts';

const dodge = {
    ...{ windup: 0, recovery: 0.1, cooldown: 2, moveFactor: 1, area: { range: 1, arc: 1 } },
    execute() {},
};
const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 60, maxHealth: 100 },
            ...{ skills: [], dodge: 'roll', otherDodges: ['glide'], stats: { dodgeRecovery: 1 } },
        },
    },
    skills: { roll: dodge, glide: dodge },
};

/** Ticks until a dodge can be used again. */
async function measure(chosen: string): Promise<number> {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    hero.chosenSkills = { dodge: chosen };
    const input = { move: { x: 0, y: 0 }, aim: { x: 5, y: 0 } };
    await simulation.step(new Map([[hero.id, { ...input, skill: 'dodge' as const }]]));
    expect(hero.cooldowns[chosen]).toBeGreaterThan(0);
    let ticks = 0;
    while (hero.cooldowns[chosen] !== undefined && ticks < 500) {
        await simulation.step(new Map([[hero.id, input]]));
        ticks++;
    }
    return ticks;
}

it('Dodge Recovery brings back whichever dodge a player has chosen', async () => {
    const usual = await measure('roll');
    expect(usual).toBeLessThan(70);
    expect(await measure('glide')).toBe(usual);
});
