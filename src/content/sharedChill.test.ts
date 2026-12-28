import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import { giveBuff } from '../sim/buffs.ts';
import { getExperienceAt } from '../sim/levels.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';
import { SKILLED_LEVEL } from '../../tests/support/skilledLevel.ts';

it('The Devil does not hand out a chill past composure', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const witch = spawnActor(world, content, 'hexdealer', { x: 0, y: 0 });
    witch.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    const grunt = spawnActor(world, content, 'grunt', { x: 6, y: 1 });
    const boss = spawnActor(world, content, 'unhugged', { x: 6, y: -1 });
    grunt.health = boss.health = 1e6;
    giveBuff(content, grunt, 'chilled', witch.id, { stacks: 95 });
    const slot = (content.classes.hexdealer.skills as readonly string[]).indexOf('theDevil');
    for (let tick = 0; tick < 60; tick++) {
        const input = { move: { x: 0, y: 0 }, aim: { x: 6, y: 0 } };
        await simulation.step(
            new Map([[witch.id, tick === 0 ? { ...input, skill: slot } : input]]),
        );
    }
    // It is worn down by that, as by any other cold.
    expect(boss.composure?.['frozen']?.by).toBeLessThan(0);
    expect(boss.buffs['chilled']?.stacks ?? 0).toBeLessThan(50);
});
