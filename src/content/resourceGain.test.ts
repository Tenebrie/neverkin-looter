import { expect, it } from 'vitest';
import { strictHost } from '../../tests/support/host.ts';
import type { ActorDef, Content } from '../sim/content.ts';
import { getActorDef, getSkillDef } from '../sim/content.ts';
import { createSimulation } from '../sim/simulation.ts';
import type { Actor, ActorInput } from '../sim/world.ts';
import { createWorld, spawnActor } from '../sim/world.ts';
import { content as game } from './gameContent.ts';

const SECONDS = 2.5;
const post: ActorDef = {
    ...{ radius: 0.5, moveSpeed: 0, acceleration: 1, maxHealth: 1e9 },
    ...{ team: 'monsters', skills: [] },
};

/** What a builder fills in a while of holding its key, in front of so many enemies in a heap. */
async function build(kind: string, skill: string, enemies: number): Promise<number> {
    const def = getActorDef(game, { kind });
    const content: Content = {
        ...game,
        actors: { ...game.actors, post, [kind]: { ...def, skills: [skill] } },
    };
    const world = createWorld(1);
    const simulation = createSimulation(content, world, strictHost);
    const me = spawnActor(world, content, kind, { x: 0, y: 0 });
    for (let at = 0; at < enemies; at++)
        spawnActor(world, content, 'post', { x: 2.6, y: (at - (enemies - 1) / 2) * 0.4 });
    const count = ({ buffs }: Actor) =>
        // Whoever ties others spends what is out.
        (def.ties ? [def.ties.out] : (def.vessel?.buffs ?? [])).reduce(
            (sum, name) => sum + (buffs[name]?.stacks ?? 0),
            0,
        );
    const before = count(me);
    const input: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 2.6, y: 0 }, skill: 0 };
    for (let tick = 0; tick < SECONDS * 60; tick++) {
        me.position = { x: 0, y: 0 };
        await simulation.step(new Map([[me.id, input]]));
    }
    return count(me) - before;
}

const builders = Object.keys(game.classes).flatMap((kind) =>
    getActorDef(game, { kind })
        .skills.filter((skill) => getSkillDef(game, skill).category === 'basic')
        .map((skill) => [kind, skill] as const),
);

it.each(builders)('a %s gets as much from %s for a crowd as for one', async (kind, skill) => {
    const [one, five] = [await build(kind, skill, 1), await build(kind, skill, 5)];
    expect(one).toBeGreaterThan(0);
    // A part of one is given by chance.
    expect(Math.abs(five - one)).toBeLessThanOrEqual(1);
});
