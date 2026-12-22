import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import { giveBuff } from '../../sim/buffs.ts';
import { getExperienceAt } from '../../sim/levels.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content } from '../gameContent.ts';

it('keeps everyone in front of her until she stops, and closer together than before', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const briar = spawnActor(world, content, 'briar', { x: -6, y: 0 });
    briar.experience = getExperienceAt(content.levels, 3);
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

it('pushes nobody through a wall, however hard she runs into it', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    // A room, a wall one cell thick from x = 1012 to 1014, and another room behind it.
    const dungeon = {
        origin: { x: 1000, y: 1000 },
        cell: 2,
        rows: ['#########', '#.....#.#', '#.....#.#', '#.....#.#', '#########'],
        entrance: { x: 1003, y: 1005 },
    };
    world.rift = { dungeon, props: [], openedAt: 0 };
    const briar = spawnActor(world, content, 'briar', { x: 1003, y: 1005 });
    briar.experience = getExperienceAt(content.levels, 3);
    giveBuff(content, briar, 'sap', briar.id, { stacks: 100 });
    const crowd = [-0.8, 0, 0.8].map((y) =>
        spawnActor(world, content, 'grunt', { x: 1006, y: 1005 + y }),
    );
    for (const grunt of crowd) grunt.health = 1000;

    const slot = content.actors.briar.skills.indexOf('stampede');
    const input = { move: { x: 0, y: 0 }, aim: { x: 1100, y: 1005 } };
    for (let i = 0; i < 60; i++)
        await simulation.step(new Map([[briar.id, { ...input, skill: slot }]]));
    while (briar.action) await simulation.step(new Map([[briar.id, input]]));

    for (const { position } of [briar, ...crowd]) expect(position.x).toBeLessThan(1012);
});
