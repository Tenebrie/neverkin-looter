import { expect, it } from 'vitest';
import { strictHost } from '../../../tests/support/host.ts';
import type { ActorDef, Content } from '../../sim/content.ts';
import { createSimulation } from '../../sim/simulation.ts';
import { createWorld, spawnActor } from '../../sim/world.ts';
import { content as game } from '../gameContent.ts';
import { toRadians } from '../defineSkill.ts';
import { quillVolley } from './quillVolley.ts';

const target: ActorDef = {
    team: 'players',
    radius: 0.5,
    moveSpeed: 0,
    acceleration: 1000,
    maxHealth: 100,
    skills: [],
};
// Three spines, 20 degrees apart, that fly 9 units in 1.3 seconds.
const values = { damage: 10, spines: 3, width: 0.2, range: 9, spread: toRadians(40) };
const content: Content = {
    ...game,
    actors: { ...game.actors, target },
    skills: { ...game.skills, quillVolley: { ...quillVolley, windup: 0.8, values } },
};

const isHit = ({ health }: { health: number }) => health < 100;

it('turns its back first, then fires a fan of slow spines that can be stood between', async () => {
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const rat = spawnActor(world, content, 'quillRat', { x: 0, y: 0 });
    rat.facing = 0;
    const at = (degrees: number, distance: number) =>
        spawnActor(world, content, 'target', {
            x: Math.cos(toRadians(degrees)) * distance,
            y: Math.sin(toRadians(degrees)) * distance,
        });
    // On each of the three lines, one close by and one further away. Between two lines.
    const onLines = [at(-20, 3), at(0, 6), at(20, 3)];
    const between = at(10, 7);
    const behind = at(180, 3);
    const aim = { x: 10, y: 0 };
    const step = (skill?: number) =>
        simulation.step(
            new Map([[rat.id, { move: { x: 0, y: 0 }, aim, ...(skill === 0 && { skill }) }]]),
        );
    await step(0);
    for (let tick = 0; tick < 0.75 * 60; tick++) await step();
    // Nothing yet while it bristles.
    expect(onLines.map(isHit)).toEqual([false, false, false]);
    // The close ones are hit before the far one, a third of a second after it fires.
    for (let tick = 0; tick < 0.5 * 60; tick++) await step();
    expect(onLines.map(isHit)).toEqual([true, false, true]);
    for (let tick = 0; tick < 1.2 * 60; tick++) await step();
    expect(onLines.map(isHit)).toEqual([true, true, true]);
    expect([between, behind].map(isHit)).toEqual([false, false]);
    // Once each, for about what a spine does.
    for (const { health } of onLines) expect(health).toBeGreaterThan(85);
});
