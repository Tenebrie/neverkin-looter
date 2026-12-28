import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Session } from '../../src/client/session.ts';
import { createSession } from '../../src/client/session.ts';
import { content } from '../../src/content/gameContent.ts';
import type { Connection, Message } from '../../src/net/connection.ts';
import { addLag } from '../../src/net/connection.ts';
import { createMeter } from '../../src/net/meter.ts';
import type { ServerMessage } from '../../src/net/protocol.ts';
import { createGame } from '../../src/server/game.ts';
import { TICK_RATE } from '../../src/sim/config.ts';
import { getActorDef } from '../../src/sim/content.ts';
import { isInside } from '../../src/sim/dungeon.ts';
import { createRng, getNextFloat } from '../../src/sim/rng.ts';
import type { ActorInput, Vec2 } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';
import { getSpotBesideRiftstone } from '../support/besideRiftstone.ts';

const still: ActorInput = { move: { x: 0, y: 0 }, aim: { x: 0, y: 0 } };
const north: ActorInput = { ...still, move: { x: 0, y: -1 } };

/** Two connected ends that deliver immediately. Closing the first one tells the second. */
function createPair(): [Connection, Connection] {
    let onClose = () => {};
    const handlers: ((data: Message) => void)[] = [() => {}, () => {}];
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

interface Client {
    session: Session;
    input: ActorInput;
    meter: ReturnType<typeof createMeter>;
    /** Where each actor was drawn, per frame. */
    drawn: Map<number, Vec2[]>;
    /** The type of every message that arrived as text. */
    told: string[];
    leave: () => void;
}

function setup(lag: number) {
    const game = createGame(content, 'player', () => 4, strictHost);
    const clients: Client[] = [];
    const join = (key?: string): Client => {
        const [near, far] = createPair();
        const meter = createMeter();
        const told: string[] = [];
        const connection: Connection = {
            ...near,
            onMessage: (handler) =>
                near.onMessage((data) => {
                    if (typeof data === 'string')
                        told.push((JSON.parse(data) as ServerMessage).type);
                    handler(data);
                }),
        };
        const diagnostics = { meter, describe: () => ({}) };
        const session = createSession(addLag(connection, lag), content, diagnostics);
        game.join(far, key);
        const leave = () => {
            near.close();
            clients.splice(clients.indexOf(client), 1);
        };
        const client: Client = { session, input: still, meter, drawn: new Map(), told, leave };
        clients.push(client);
        return client;
    };
    let frames = 0;
    const run = async (seconds: number) => {
        for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) {
            for (const { session, input, drawn } of clients) {
                if (!session.paused) session.tick(input);
                for (const { id, position } of session.frame(1 / TICK_RATE, 1).actors) {
                    drawn.set(id, [...(drawn.get(id) ?? []), { ...position }]);
                }
            }
            await game.tick();
            frames++;
            vi.advanceTimersByTime(frames % 3 === 0 ? 16 : 17);
        }
    };
    const onServer = ({ session }: Client) => {
        const actor = game.world.actors.find(({ id }) => id === session.playerId);
        if (!actor) throw new Error('Not on the server');
        return actor;
    };
    const press = async (client: Client, input: Partial<ActorInput>) => {
        client.input = { ...still, ...input };
        await run(1 / TICK_RATE);
        client.input = still;
    };
    return { game, join, run, onServer, press };
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
    const rng = createRng(1);
    vi.spyOn(Math, 'random').mockImplementation(() => getNextFloat(rng));
});
afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

it.each([0, 100, 250])('goes through a rift and back with %i ms of lag', async (lag) => {
    const { game, join, run, onServer, press } = setup(lag);
    const [a, b] = [join(), join()];
    await run(1);
    const { portal } = content.rift;
    onServer(a).position = getSpotBesideRiftstone();
    await run(0.6);
    await press(a, { interact: true });
    await run(0.6);
    const { rift } = game.world;
    if (!rift) throw new Error('No rift');
    expect(a.session.world.rift).toEqual(rift);
    expect(b.session.world.rift).toEqual(rift);

    onServer(a).position = { x: portal.position.x, y: portal.position.y + 2 };
    await run(0.6);
    a.input = north;
    await run(0.9);
    a.input = still;
    await run(0.6);
    const inside = { ...onServer(a).position };
    expect(isInside(rift.dungeon, inside)).toBe(true);
    expect(a.session.player?.position).toEqual(inside);

    // Walls are predicted too, so running into one never needs a correction.
    a.meter.take();
    a.input = { ...still, move: { x: -1, y: 0.4 } };
    await run(3);
    a.input = still;
    await run(0.6);
    expect(a.meter.take()).not.toHaveProperty('correction');
    expect(a.session.player?.position).toEqual(onServer(a).position);

    // Those in the town don't hear about the rift's inhabitants, but players do about each other.
    const idOfB = b.session.playerId;
    expect(b.session.world.actors.map(({ kind }) => kind).sort()).toEqual([
        'player',
        'player',
        'targetDummy',
    ]);
    expect(b.session.player?.id).toBe(idOfB);
    expect(a.session.world.actors.some(({ id }) => id === idOfB)).toBe(true);
    expect(a.session.world.actors.some(({ kind }) => kind === 'targetDummy')).toBe(false);

    // Being attacked would interrupt this, so whatever they have let loose lands first.
    game.world.actors = game.world.actors.filter(
        ({ asleep, position, id }) => asleep || position.x < 900 || id === a.session.playerId,
    );
    await run(1);
    await press(a, { skill: 'recall' });
    await run(3);
    expect(onServer(a).position).toEqual(content.rift.arrival);
    // Both players and the target dummy.
    expect(b.session.world.actors).toHaveLength(3);

    // Nobody is ever drawn on the way between the two places.
    for (const { drawn } of [a, b]) {
        for (const { x } of drawn.get(a.session.playerId ?? -1) ?? []) {
            expect(x < 20 || x > 1000).toBe(true);
        }
    }
});

it('lets a player who left go on at the same place', async () => {
    const { game, join, run, onServer, press } = setup(0);
    const before = join('me');
    await run(0.1);
    onServer(before).position = getSpotBesideRiftstone();
    await press(before, { interact: true });
    const dungeon = game.world.rift?.dungeon;
    if (!dungeon) throw new Error('No rift');
    const spot = { x: dungeon.entrance.x + 1, y: dungeon.entrance.y };
    Object.assign(onServer(before), { position: { ...spot }, health: 60 });
    before.leave();
    expect(game.world.actors.some(({ kind }) => kind === 'player')).toBe(false);

    const after = join('me');
    expect(onServer(after)).toMatchObject({ position: spot, health: 60 });
    await run(0.1);
    expect(after.session.world.rift?.dungeon).toEqual(dungeon);
    // Somebody else starts in the town, also with the key of someone who is here.
    for (const key of [undefined, 'you', 'me']) {
        expect(isInside(dungeon, onServer(join(key)).position)).toBe(false);
    }
});

it('brings a player who left home if their rift has closed', async () => {
    const { game, join, run, onServer, press } = setup(0);
    const [leaver, other] = [join('me'), join('you')];
    await run(0.1);
    onServer(other).position = getSpotBesideRiftstone();
    await press(other, { interact: true });
    const entrance = game.world.rift?.dungeon.entrance;
    if (!entrance) throw new Error('No rift');
    onServer(leaver).position = { ...entrance };
    leaver.leave();
    await press(other, { interact: true });
    await run(0.1);
    expect(game.world.rift).toBeNull();
    await press(other, { interact: true });
    expect(game.world.rift).not.toBeNull();
    expect(onServer(join('me')).position).toEqual(content.rift.arrival);
});

it('sends the map of a rift once, and after that only how far along it is', async () => {
    const { game, join, run, onServer, press } = setup(50);
    const [a, b] = [join(), join()];
    await run(0.5);
    const inTown = content.room.entities.map(({ kind }) => kind);
    const kinds = ({ session }: Client) => session.world.plainEntities.map(({ kind }) => kind);
    expect(kinds(a)).toEqual(inTown);
    onServer(a).position = getSpotBesideRiftstone();
    await press(a, { interact: true });
    await run(0.5);
    const chests = kinds(b).filter((kind) => kind === 'sideChest');
    expect(chests.length).toBeGreaterThan(0);
    expect(kinds(b)).toEqual([...inTown, ...chests, 'portal']);

    // Someone is inside, so closing it takes a while, and can be taken back.
    const { rift } = game.world;
    if (!rift) throw new Error('No rift');
    onServer(b).position = { ...rift.dungeon.entrance };
    for (const isClosing of [true, false]) {
        await press(a, { interact: true });
        await run(0.5);
        expect(game.world.rift?.closesAt !== undefined).toBe(isClosing);
        for (const { session } of [a, b]) expect(session.world.rift).toEqual(game.world.rift);
    }
    const boss = game.world.actors.find((actor) => getActorDef(content, actor).loot === 'boss');
    if (!boss) throw new Error('No boss');
    boss.health = 0;
    await run(0.5);
    expect(kinds(b)).toEqual([...inTown, ...chests, 'portal', 'exitPortal']);
    expect(a.session.world.rift).toEqual(game.world.rift);
    const aboutRift = b.told.filter((type) => type.startsWith('rift'));
    expect(aboutRift).toEqual(['rift', 'riftStatus', 'riftStatus', 'riftStatus']);
});
