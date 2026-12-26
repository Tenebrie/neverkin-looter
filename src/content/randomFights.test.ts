import { expect, it } from 'vitest';
import { playFight } from '../../tests/support/randomFights.ts';
import { getSeeds } from '../../tests/support/randomRuns.ts';
import { getRadius } from '../sim/actorStats.ts';
import { rollItem } from '../sim/affixes.ts';
import { createGroundSource } from '../sim/ground.ts';
import { getSkillDef } from '../sim/content.ts';
import { createSimulation } from '../sim/simulation.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content } from './gameContent.ts';

const SECONDS = 8;
/** The longest one takes about 2 s, and several times that on a busy computer. In milliseconds. */
const TIME_LIMIT = 30_000;
/** How far into something solid others may push someone for a moment, in world units. */
const SQUEEZE = 0.3;

it.each(getSeeds(6))(
    'nothing goes wrong in the random fight %i',
    { timeout: TIME_LIMIT },
    async (seed) => {
        const groundFor = createGroundSource(content);
        const game = { content, createSimulation, createWorld, spawnActor, rollItem };
        for await (const { tick, world, errors } of playFight(game, seed, SECONDS)) {
            const ground = groundFor(world);
            const problems = world.actors.flatMap((actor) => {
                const { kind, position, velocity, health, action } = actor;
                // Over what is low, and only for as long as the leap takes.
                const isLeaping =
                    action && getSkillDef(content, action.skill).carries?.by === 'leap';
                const body = { position: { ...position }, velocity: { ...velocity } };
                ground.confine(body, getRadius(content, actor));
                const depth = Math.hypot(
                    body.position.x - position.x,
                    body.position.y - position.y,
                );
                return [
                    ...(Number.isFinite(health) && health >= 0
                        ? []
                        : [`${kind} has ${health} health`]),
                    ...(isLeaping || depth <= SQUEEZE
                        ? []
                        : [`${kind} is ${depth.toFixed(2)} inside a wall`]),
                ];
            });
            expect([...errors, ...problems], `at tick ${tick}`).toEqual([]);
        }
    },
);
