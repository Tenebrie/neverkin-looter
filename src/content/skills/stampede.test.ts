import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { giveBuff } from '../../sim/buffs.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content } from '../gameContent.ts';

it('keeps everyone in front of her until she stops, and closer together than before', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const briar = spawnActor(world, content, 'briar', { x: -6, y: 0 });
    giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
    const crowd = [
        [2.5, -1.2],
        [3.5, 0],
        [5, 1.2],
    ].map(([x = 0, y = 0]) => spawnActor(world, content, 'grunt', { x: x - 6, y }));
    for (const grunt of crowd) grunt.health = 1000;

    const slot = content.actors.briar.skills.indexOf('stampede');
    const input = { move: { x: 0, y: 0 }, aim: { x: 100, y: 0 } };
    await simulation.step(new Map([[briar.id, { ...input, skill: slot }]]));
    expect(briar.action?.skill).toBe('stampede');
    // Held for a while, then let go.
    for (let i = 0; i < 36; i++)
        await simulation.step(new Map([[briar.id, { ...input, skill: slot }]]));
    while (briar.action) await simulation.step(new Map([[briar.id, input]]));

    expect(briar.position.x).toBeGreaterThan(2);
    for (const { position } of crowd) {
        expect(position.x).toBeGreaterThan(briar.position.x);
        expect(Math.abs(position.y)).toBeLessThan(1);
    }
});
