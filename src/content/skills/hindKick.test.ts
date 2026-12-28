import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { getExperienceAt } from '../../sim/levels.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content } from '../gameContent.ts';
import { SKILLED_LEVEL } from '../../../tests/support/skilledLevel.ts';

it('hits everyone in the circle that its effect shows, and nobody else', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const briar = spawnActor(world, content, 'warden', { x: 0, y: 0 });
    briar.experience = getExperienceAt(content.levels, SKILLED_LEVEL);
    const { range } = content.skills.hindKick.area;
    const add = (x: number, y: number) => {
        // Too far away from the middle to have walked out of the circle, or into it, by then.
        const grunt = spawnActor(world, content, 'grunt', { x: range / 2 + x, y });
        grunt.health = 1000;
        return grunt;
    };
    const inside = [add(range * 0.9, 0), add(0, range * 0.9), add(0, -range * 0.9)];
    const outside = [add(range + 3, 0), add(0, range + 3)];

    const input = { move: { x: 0, y: 0 }, aim: { x: 100, y: 0 } };
    const skill = content.classes.warden.skills.indexOf('hindKick');
    await simulation.step(new Map([[briar.id, { ...input, skill }]]));
    while (briar.action) await simulation.step(new Map([[briar.id, input]]));

    for (const { health } of inside) expect(health).toBeLessThan(1000);
    for (const { health } of outside) expect(health).toBe(1000);
});
