import { expect, it } from 'vitest';
import { content } from '../content/gameContent.ts';
import { getActorDef } from '../sim/content.ts';
import { createGround } from '../sim/ground.ts';
import { moveActor } from '../sim/movement.ts';
import type { Vec2 } from '../sim/world.ts';
import { createWorld, populateRoom, spawnActor } from '../sim/world.ts';
import { getTownWays } from './townWays.ts';
import type { Destination } from './walkToGoal.ts';
import { createWalkToGoal } from './walkToGoal.ts';

const drop = (x: number, y: number): Destination => ({
    ...{ position: { x, y }, arrival: 1, stalledReach: 1.5 },
});
const world = createWorld();
populateRoom(world, content);
const ground = createGround(content, { rift: null, plainEntities: world.plainEntities });

function walk(from: Vec2, to: Destination) {
    const player = spawnActor(createWorld(), content, 'player', from);
    const def = getActorDef(content, player);
    const walker = createWalkToGoal(() => to);
    walker.start('there');
    for (let tick = 0; tick < 1800; tick++) {
        const step = walker.step(player, ground, def.radius);
        if (step?.type !== 'walk') return { end: step?.type, tick, at: player.position };
        moveActor(player, step.move, def, ground);
    }
    return { end: 'never', at: player.position };
}

it.each([
    ['from the raft to the market', { x: 19, y: 20.4 }, drop(16, 9)],
    ['from the raft to the cook', { x: 12, y: 20.4 }, drop(14, 10)],
    ['from the market to the raft', { x: 16, y: 9 }, drop(19, 20.4)],
    ['from the workshop to the raft', { x: 16, y: -2 }, drop(14, 20.4)],
    ['along the raft', { x: 11, y: 20.4 }, drop(20, 20.4)],
    ['from the home to the raft', { x: -13, y: 9 }, drop(12, 20.4)],
    ['to something right by the frogs', { x: 16, y: 9 }, drop(15, 18.6)],
])('leads a click %s', (_name, from, to) => {
    expect(ground.isOpen(from) && ground.isOpen(to.position)).toBe(true);
    expect(walk(from, to)).toMatchObject({ end: 'arrive' });
});

it('knows a way over the raft, as over any other deck', () => {
    const { radius } = getActorDef(
        content,
        spawnActor(createWorld(), content, 'player', { x: 0, y: 0 }),
    );
    const way = getTownWays(ground, radius).find(
        { x: 16, y: 9 },
        { position: { x: 19, y: 20.4 }, reach: 1.5 },
    );
    expect(way).toBeDefined();
});
