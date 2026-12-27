import { expect, it } from 'vitest';
import { createSnapshotDecoder, createSnapshotEncoder } from '../../src/net/snapshot.ts';
import type { Content } from '../../src/sim/content.ts';
import { createWorld, spawnActor } from '../../src/sim/world.ts';

const content: Content = {
    room: { width: 60, height: 60 },
    actors: {
        hero: {
            ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 60, maxHealth: 100 },
            ...{ skills: [], respawnTime: 1 },
        },
    },
    skills: {},
};

it('tells players that they are still running out a leap', () => {
    const world = createWorld(1);
    const hero = spawnActor(world, content, 'hero', { x: 0, y: 0 });
    hero.velocity = { x: 13, y: 0 };
    hero.runOut = 40;
    const encode = createSnapshotEncoder(content, hero.id) as unknown as (
        snapshot: object,
    ) => Uint8Array;
    const { tick, actors, plainEntities, drops } = world;
    const data = encode({ tick, paused: false, ack: 0, actors, plainEntities, drops, events: [] });
    const [own] = createSnapshotDecoder()(data).actors;
    expect(own?.velocity).toEqual({ x: 13, y: 0 });
    expect(own?.runOut).toBe(40);
});
