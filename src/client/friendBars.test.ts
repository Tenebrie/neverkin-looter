import { expect, it } from 'vitest';
import { createWorld, spawnActor } from '../sim/world.ts';
import type { Content } from '../sim/content.ts';
import type { Rift } from '../sim/rift.ts';
import { describeFriends } from './friendBars.ts';

const body = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 80, skills: [] };
const content: Content = {
    room: { width: 30, height: 30 },
    actors: {
        healer: { ...body, team: 'players', name: 'Healer' },
        mob: { ...body, team: 'monsters' },
    },
    skills: {},
};
const rift: Rift = {
    dungeon: {
        origin: { x: 1000, y: 1000 },
        cell: 2,
        rows: ['####', '#..#', '####'],
        entrance: { x: 1003, y: 1003 },
    },
    props: [],
    openedAt: 0,
};

it('tells the level of friends, where there are levels', () => {
    const leveled = { ...content, levels: { thresholds: [10], worth: { ordinary: 1, ranks: {} } } };
    const world = createWorld(1);
    const self = spawnActor(world, leveled, 'healer', { x: 0, y: 0 });
    const friend = spawnActor(world, leveled, 'healer', { x: 1, y: 0 });
    friend.experience = 12;
    const [shown] = describeFriends(leveled, self, world.actors, null, () => true);
    expect(shown?.level).toBe(2);
    const [plain] = describeFriends(content, self, world.actors, null, () => true);
    expect(plain).not.toHaveProperty('level');
});

it('tells how every other player is doing, and where they are', () => {
    const world = createWorld(1);
    const self = spawnActor(world, content, 'healer', { x: 0, y: 0 });
    const friend = spawnActor(world, content, 'healer', { x: 0, y: 12 });
    spawnActor(world, content, 'mob', { x: 1, y: 0 });
    friend.health = 20;
    const describeOne = (isInSight: boolean) => {
        const friends = describeFriends(content, self, world.actors, rift, () => isInSight);
        expect(friends).toHaveLength(1);
        return friends[0];
    };

    expect(describeOne(true)).toMatchObject({ name: 'Healer', health: 0.25, note: '' });
    expect(describeOne(true)?.direction).toBeUndefined();
    // Straight down on the screen.
    expect(describeOne(false)?.direction).toBeCloseTo(Math.PI / 2);

    // There is no way to walk there, so there is nothing to point at.
    friend.position = { ...rift.dungeon.entrance };
    expect(describeOne(false)).toMatchObject({ note: 'In the rift', direction: undefined });
    const [training] = describeFriends(
        ...([content, self, world.actors] as const),
        { ...rift, training: { pens: [] } },
        () => false,
    );
    expect(training?.note).toBe('In training');
    self.position = { ...rift.dungeon.entrance };
    friend.position = { x: 0, y: 0 };
    expect(describeOne(false)).toMatchObject({ note: 'In the town', direction: undefined });

    friend.health = 0;
    expect(describeOne(false)).toMatchObject({ note: 'Fallen', health: 0 });
});
