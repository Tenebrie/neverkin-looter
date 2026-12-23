import { expect, it } from 'vitest';
import { playFight } from '../../tests/support/randomFights.ts';
import { getSeeds } from '../../tests/support/randomRuns.ts';
import { getRadius } from '../sim/actorStats.ts';
import { createGroundSource } from '../sim/ground.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

const SECONDS = 8;
/** How far into something solid others may push someone for a moment, in world units. */
const SQUEEZE = 0.3;

it.each(getSeeds(6))('nothing goes wrong in the random fight %i', async (seed) => {
    const groundFor = createGroundSource(content);
    const game = { content, createSimulation, createWorld, spawnActor };
    for await (const { tick, world, errors } of playFight(game, seed, SECONDS)) {
        const ground = groundFor(world);
        const problems = world.actors.flatMap((actor) => {
            const { kind, position, velocity, health } = actor;
            const body = { position: { ...position }, velocity: { ...velocity } };
            ground.confine(body, getRadius(content, actor));
            const depth = Math.hypot(body.position.x - position.x, body.position.y - position.y);
            return [
                ...(Number.isFinite(health) && health >= 0 ? [] : [`${kind} has ${health} health`]),
                ...(ground.isOpen(position) ? [] : [`${kind} is outside`]),
                ...(depth <= SQUEEZE ? [] : [`${kind} is ${depth.toFixed(2)} inside a wall`]),
            ];
        });
        expect([...errors, ...problems], `at tick ${tick}`).toEqual([]);
    }
});
