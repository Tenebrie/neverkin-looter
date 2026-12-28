import { describe, expect, it, vi } from 'vitest';
import type { Session } from '../../src/client/session.ts';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { createSnapshotDecoder, createSnapshotEncoder } from '../../src/net/snapshot.ts';
import type { Game } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import { getLevel } from '../../src/sim/levels.ts';
import { canPickUp } from '../../src/sim/loot.ts';
import type { Actor, ActorInput, World } from '../../src/sim/world.ts';
import { createWorld, spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const body = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 40 };
const quick = { windup: 0.1, recovery: 0.2, moveFactor: 1, area: { range: 3, arc: 1 } };
const start = { x: 1003, y: 1003 };
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: { ...body, team: 'players', skills: ['jab', 'late'], opensAt: { late: 2 } },
        mob: { ...body, team: 'monsters', skills: [] },
    },
    skills: { jab: { ...quick, execute() {} }, late: { ...quick, execute() {} } },
    levels: { thresholds: [20, 50], worth: { ordinary: 10, ranks: {} } },
    rift: {
        portal: { kind: 'gate', position: { x: 5, y: 0 } },
        arrival: { x: 0, y: 0 },
        exit: 'gate',
        closeDelay: 1,
        levels: { highest: 3 },
        generate: () => {
            throw new Error('Not opened here');
        },
    },
    entities: { gate: {} },
};

const still: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 0, y: 0 } };

function createPair(): [Connection, Connection] {
    const handlers: ((data: Message) => void)[] = [() => {}, () => {}];
    let onClose = () => {};
    const end = (own: number): Connection => ({
        send: (data) => handlers[1 - own]?.(data),
        close: () => onClose(),
        onMessage: (handler) => (handlers[own] = handler),
        onClose: (handler) => {
            if (own === 1) onClose = handler;
        },
    });
    return [end(0), end(1)];
}

function join(game: Game, key?: string) {
    const [near, far] = createPair();
    const session: Session = createSession(near, content);
    game.join(far, key);
    const actor = (): Actor => {
        const found = game.world.actors.find(({ id }) => id === session.playerId);
        if (!found) throw new Error('Not on the server');
        return found;
    };
    return { session, actor, leave: () => near.close() };
}

describe('experience', () => {
    it('is exact for ourselves and for others, whose level goes by it', () => {
        const world = createWorld(1);
        const [own, friend, mob] = ['hero', 'hero', 'mob'].map((kind) =>
            spawnActor(world, content, kind, { x: 0, y: 0 }),
        ) as [Actor, Actor, Actor];
        const encode = createSnapshotEncoder(own.id);
        const decode = createSnapshotDecoder();
        const send = () => {
            const { tick, actors, plainEntities, drops } = world;
            const sent = { tick, paused: false, ack: 0, actors, plainEntities, drops, events: [] };
            const received = decode(encode(sent)).actors;
            return [own, friend, mob].map(
                ({ id }) => received.find((actor) => actor.id === id)?.experience,
            );
        };
        expect(send()).toEqual([0, 0, undefined]);
        own.experience = 10 / 7;
        friend.experience = 20 - 1 / 3;
        expect(send()).toEqual([10 / 7, 20 - 1 / 3, undefined]);
        // Nothing changed, so it is not sent, and still known.
        world.tick++;
        expect(send()).toEqual([10 / 7, 20 - 1 / 3, undefined]);
    });

    it('is kept by a player who leaves and comes back', () => {
        const game = createGame(content, 'hero', () => 1, strictHost);
        const [first] = [join(game, 'me'), join(game, 'you')];
        first.actor().experience = 23.5;
        first.leave();
        expect(join(game, 'me').actor().experience).toBe(23.5);
        expect(join(game).actor().experience).toBe(0);
    });

    it('leaves with a player who is the same to the world when they come back', () => {
        const game = createGame(content, 'hero', () => 1, strictHost);
        const [first, friend] = [join(game, 'me'), join(game, 'you')];
        const { id } = first.actor();
        const drop = {
            ...{ id: 900, item: { id: 901, kind: 'cap' }, owner: id, freeAt: 1e6, droppedAt: 0 },
            ...{ position: { x: 0, y: 0 }, from: { x: 0, y: 0 } },
        };
        game.world.drops = [drop];
        first.leave();
        const back = join(game, 'me').actor();
        expect(back.id).toBe(id);
        expect(canPickUp(drop, back, 1)).toBe(true);
        expect(canPickUp(drop, friend.actor(), 1)).toBe(false);
        // Someone new in the meantime never gets the id of someone else.
        const ids = [back, friend.actor(), join(game, 'new').actor()].map((actor) => actor.id);
        expect(new Set(ids).size).toBe(3);
    });

    describe('in a saved world', () => {
        const createSave = (): World => {
            const world = createWorld(7);
            const dungeon = { origin: { x: 1000, y: 1000 }, cell: 2, rows: ['###', '#.#', '###'] };
            world.rift = { dungeon: { ...dungeon, entrance: start }, props: [], openedAt: 0 };
            spawnActor(world, content, 'hero', { ...start });
            return world;
        };

        it('is what it was, and so is how far rifts are completed', async () => {
            const save = createSave();
            const [hero] = save.actors as [Actor];
            hero.experience = 21;
            save.completedRiftLevel = 1;
            const game = createGame(content, 'hero', () => 1, strictHost, undefined, save);
            const { session, actor } = join(game, 'me');
            expect(getLevel(content, actor())).toBe(2);
            for (let i = 0; i < 4; i++) await game.tick();
            expect(session.player?.experience).toBe(21);
            expect(session.world.completedRiftLevel).toBe(1);
        });

        it('from before there were levels is that of a new player', async () => {
            const save = createSave();
            const [hero] = save.actors as [Actor];
            delete hero.experience;
            const later: Content = {
                ...content,
                levels: { thresholds: [20, 50], start: 2, worth: { ordinary: 10, ranks: {} } },
            };
            for (const [played, level] of [
                [content, 1],
                [later, 2],
            ] as const) {
                const game = createGame(played, 'hero', () => 1, strictHost, undefined, save);
                const { session, actor } = join(game, 'me');
                expect(getLevel(played, actor())).toBe(level);
                expect(actor().position).toEqual(start);
                for (let i = 0; i < 4; i++) await game.tick();
                expect(session.world.rift).not.toBeNull();
            }
        });
    });
});

it('a locked skill is refused by the server, and never predicted by the client', async () => {
    const report = vi.fn();
    const host = { ...strictHost, onDisagreement: report };
    const game = createGame(content, 'hero', () => 1, host);
    const { session, actor } = join(game);
    const run = async (input: Partial<ActorInput>) => {
        const used = { server: false, client: false, shown: false };
        for (let i = 0; i < 20; i++) {
            if (!session.paused) session.tick({ ...still, ...input });
            const { events } = session.frame(1 / 60, 1);
            await game.tick();
            used.server ||= actor().action?.skill === 'late';
            used.client ||= session.player?.action?.skill === 'late';
            used.shown ||= events.some((event) => event.type === 'skill');
        }
        return used;
    };
    await run({});
    expect(await run({ skill: 1 })).toEqual({ server: false, client: false, shown: false });
    actor().experience = 20;
    await run({});
    expect(await run({ skill: 1 })).toEqual({ server: true, client: true, shown: true });
    expect(report).not.toHaveBeenCalled();
});
