import { expect, it } from 'vitest';
import type { Session } from '../../src/client/session.ts';
import { createSession } from '../../src/client/session.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import type { Game } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import type { Content } from '../../src/sim/content.ts';
import { canPickUp } from '../../src/sim/loot.ts';
import type { Actor, ActorInput, World } from '../../src/sim/world.ts';
import { createWorld, spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const body = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 40 };
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: { ...body, team: 'players', skills: [] },
        ghost: { ...body, team: 'players', skills: [] },
        // Bites whenever it can.
        mob: {
            ...body,
            team: 'monsters',
            skills: ['bite'],
            think: () => ({ move: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, skill: 0 }),
        },
    },
    skills: {
        bite: {
            windup: 0.1,
            recovery: 0.25,
            moveFactor: 0,
            area: { range: 4, arc: Math.PI * 2 },
            execute(ctx) {
                for (const target of ctx.targets()) void ctx.damage(target, 5);
            },
        },
    },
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

function join(game: Game, key: string, page?: string) {
    const [near, far] = createPair();
    const session: Session = createSession(near, content);
    game.join(far, key, page === undefined ? undefined : { page });
    const actor = (): Actor => {
        const found = game.world.actors.find(({ id }) => id === session.playerId);
        if (!found) throw new Error('Not on the server');
        return found;
    };
    return { session, actor, leave: () => near.close() };
}
type Client = ReturnType<typeof join>;

const run = (client: Client, line: string) => {
    let failed: unknown;
    client.session.command(line, { x: 0, y: 0 }, (answer) => {
        if (answer.failed) failed = answer.lines;
    });
    expect(failed).toBeUndefined();
};

/** As a report would have saved it, with something that is for the first player alone. */
function createSave(): World {
    const world = createWorld(7);
    const [first] = ['hero', 'ghost'].map((kind) =>
        spawnActor(world, content, kind, { x: 0, y: 0 }),
    ) as [Actor, Actor];
    world.drops = [
        {
            ...{ id: 900, item: { id: 901, kind: 'cap' }, owner: first.id, freeAt: 1e6 },
            ...{ droppedAt: 0, position: { x: 0, y: 0 }, from: { x: 0, y: 0 } },
        },
    ];
    world.nextId = 1000;
    return world;
}
const load = () => createGame(content, 'hero', () => 1, strictHost, undefined, createSave(), {});

it('gives nobody the id of someone who is there, in a loaded world that is reset', () => {
    const game = load();
    const [first, second] = [join(game, 'a'), join(game, 'b')];
    first.leave();
    run(second, 'reset');
    const third = join(game, 'c');
    expect(third.session.playerId).not.toBe(second.session.playerId);
});

it('leaves the others in the game when someone leaves after a reset of a loaded world', () => {
    const game = load();
    const [first, second] = [join(game, 'a'), join(game, 'b')];
    first.leave();
    run(second, 'reset');
    join(game, 'c').leave();
    expect(() => second.actor()).not.toThrow();
});

it('keeps everyone who they were in a loaded world that is reset, with what was reserved for them', () => {
    const game = load();
    const [first, second] = [join(game, 'a'), join(game, 'b')];
    const [drop] = game.world.drops;
    if (!drop) throw new Error('No drop');
    expect(canPickUp(drop, first.actor(), 1)).toBe(true);
    first.leave();
    run(second, 'reset');
    expect(second.actor().kind).toBe('ghost');
    expect(canPickUp(drop, second.actor(), 1)).toBe(false);
    // The first character is free for whoever comes next.
    const third = join(game, 'c').actor();
    expect(third.kind).toBe('hero');
    expect(canPickUp(drop, third, 1)).toBe(true);
});

it('shows whoever comes back no hit that was on its way to them before', async () => {
    for (let ticks = 1; ticks < 40; ticks++) {
        const game = createGame(content, 'hero', () => 1, strictHost);
        const first = join(game, 'me', 'page');
        spawnActor(game.world, content, 'mob', { x: 2, y: 0 });
        // Their connection is gone, so they answer nothing.
        for (let i = 0; i < ticks; i++) await game.tick();
        const { health } = first.actor();
        const back = join(game, 'me', 'page');
        expect(back.actor().health).toBe(health);
        // Out of reach, and the monster is gone: nothing can hit them any more.
        game.world.actors = game.world.actors.filter(({ kind }) => kind !== 'mob');
        const shown: string[] = [];
        for (let i = 0; i < 40; i++) {
            if (!back.session.paused) back.session.tick(still);
            shown.push(...back.session.frame(1 / 60, 1).events.map(({ type }) => type));
            await game.tick();
        }
        expect(back.actor().health).toBe(health);
        expect(shown, `after ${ticks} ticks`).not.toContain('hit');
    }
});

it('keeps everyone apart for others, when someone leaves and is back in one snapshot', async () => {
    const game = createGame(content, 'hero', () => 1, strictHost);
    const [me, friend] = [join(game, 'me', 'page'), join(game, 'friend')];
    for (let i = 0; i < 4; i++) await game.tick();
    const { id } = me.actor();
    me.actor().position = { x: 7, y: 3 };
    const back = join(game, 'me', 'page');
    for (let i = 0; i < 4; i++) await game.tick();
    expect(back.actor().id).toBe(id);
    const seen = friend.session.world.actors.filter((actor) => actor.id === id);
    expect(seen.map(({ position }) => position)).toEqual([{ x: 7, y: 3 }]);
    expect(back.session.player?.position).toEqual({ x: 7, y: 3 });
    expect(new Set(game.world.actors.map((actor) => actor.id)).size).toBe(2);
});

it('never gives an id twice while players of a new world come, go and reset', () => {
    const game = createGame(content, 'hero', () => 1, strictHost, undefined, undefined, {});
    const here = new Map<string, Client>();
    let state = 1;
    const next = (count: number) => (state = (state * 48271) % 2147483647) % count;
    for (let i = 0; i < 400; i++) {
        const key = ['a', 'b', 'c', 'd'][next(4)] ?? 'a';
        const client = here.get(key);
        if (!client) here.set(key, join(game, key, key));
        else if (next(3) === 0) run(client, 'reset');
        else if (next(2) === 0) here.set(key, join(game, key, key));
        else {
            client.leave();
            here.delete(key);
        }
        const ids = game.world.actors.map(({ id }) => id);
        expect(new Set(ids).size, `step ${i}`).toBe(here.size);
        expect(ids.every((id) => id < game.world.nextId)).toBe(true);
    }
});
