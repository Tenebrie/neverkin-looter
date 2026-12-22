import { describe, expect, it } from 'vitest';
import type { Connection } from '../../src/net/connection.ts';
import type { ServerMessage } from '../../src/net/protocol.ts';
import type { Game, IssueReport, Monitor } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import { giveBuff } from '../../src/sim/buffs.ts';
import { TICK_RATE } from '../../src/sim/config.ts';
import type { Content } from '../../src/sim/content.ts';
import type { BodyDef } from '../../src/sim/items.ts';
import type { Actor, World } from '../../src/sim/world.ts';
import { spawnEntity } from '../../src/sim/entities.ts';
import { createWorld, spawnActor } from '../../src/sim/world.ts';
import { strictHost } from '../support/host.ts';

const body: BodyDef = {
    slots: [
        {
            name: 'head',
            label: 'Head',
            takes: 'head',
            at: { x: 0, y: 0 },
            size: { width: 2, height: 2 },
        },
    ],
    size: { width: 10, height: 9 },
};
const stats = { radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, skills: [] };
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {
        hero: { ...stats, team: 'players', body, wears: ['cap'] },
        ghost: { ...stats, team: 'players', body },
        wolf: { ...stats, team: 'monsters' },
        // Howls over and over.
        howler: {
            ...stats,
            team: 'monsters',
            skills: ['howl'],
            think: (_world, _content, actor) => ({
                move: { x: 0, y: 0 },
                aim: actor.position,
                skill: 0,
            }),
        },
    },
    items: { cap: { icon: '', name: 'Cap', wornOn: 'head', shape: ['##'] } },
    buffs: { blessed: {} },
    skills: {
        howl: {
            windup: 0.1,
            recovery: 0.1,
            moveFactor: 1,
            area: { range: 1, arc: Math.PI },
            execute() {},
        },
    },
    classes: ['hero', 'ghost'],
};

/** A player's end of the game. */
interface Client {
    send(message: object): void;
    told: ServerMessage[];
    leave(): void;
    /** Once welcomed. */
    readonly id: number | undefined;
}

function join(game: Game, key?: string): Client {
    let receive: (data: string) => void = () => {};
    let close = () => {};
    const told: ServerMessage[] = [];
    const connection: Connection = {
        send: (data) => {
            if (typeof data === 'string') told.push(JSON.parse(data) as ServerMessage);
        },
        close: () => close(),
        onMessage: (handler) => (receive = handler),
        onClose: (handler) => (close = handler),
    };
    game.join(connection, key);
    return {
        send: (message) => receive(JSON.stringify(message)),
        told,
        leave: () => close(),
        get id() {
            return told.flatMap((message) =>
                message.type === 'welcome' ? message.playerId : [],
            )[0];
        },
    };
}

const actorOf = (game: Game, client: Client): Actor => {
    const actor = game.world.actors.find(({ id }) => id === client.id);
    if (!actor) throw new Error('No actor');
    return actor;
};

describe('reports', () => {
    const image = 'data:image/jpeg;base64,/9j/4AAQ';

    it('keep what happened and the world, and tell the player the name', async () => {
        const reports: IssueReport[] = [];
        const monitor: Monitor = {
            record() {},
            report() {},
            saveReport(report) {
                reports.push(structuredClone(report));
                return 'the-name';
            },
        };
        const game = createGame(content, 'hero', () => 1, strictHost, monitor);
        const client = join(game, 'a');
        spawnActor(game.world, content, 'howler', { x: 5, y: 0 });
        for (let i = 0; i < 7 * TICK_RATE; i++) await game.tick();
        client.send({ type: 'report', note: 'So loud', image, client: { renderer: 'flat' } });

        expect(client.told.at(-1)).toEqual({ type: 'reportSaved', name: 'the-name' });
        expect(reports).toHaveLength(1);
        const [report] = reports;
        const tick = 7 * TICK_RATE;
        expect(report).toMatchObject({
            note: 'So loud',
            image,
            client: { renderer: 'flat' },
            player: { id: client.id, kind: 'hero' },
            tick,
        });
        expect(report?.world.tick).toBe(tick);
        expect(report?.world.actors.map(({ kind }) => kind)).toEqual(['hero', 'howler']);
        // The last five seconds of howling.
        const howls = report?.events.filter(({ event }) => event.type === 'skill') ?? [];
        expect(howls.length).toBeGreaterThan(10);
        expect(howls[0]?.tick).toBeGreaterThan(tick - 5 * TICK_RATE);
        expect(howls[0]?.tick).toBeLessThan(tick - 4.5 * TICK_RATE);
    });

    it('answer that nothing was kept without a place to keep them', () => {
        const game = createGame(content, 'hero', () => 1, strictHost);
        const client = join(game);
        client.send({ type: 'report', note: '', image, client: {} });
        expect(client.told.at(-1)).toEqual({ type: 'reportSaved', name: null });
    });
});

describe('a loaded world', () => {
    /** Two players and a wolf, as a report would have saved them. */
    function createSave(): World {
        const world = createWorld(7);
        world.tick = 500;
        const hero = spawnActor(world, content, 'hero', { x: 3, y: -2 });
        hero.health = 4;
        giveBuff(content, hero, 'blessed', hero.id);
        spawnActor(world, content, 'wolf', { x: 8, y: 8 });
        const ghost = spawnActor(world, content, 'ghost', { x: -5, y: 1 });
        ghost.health = 7;
        return world;
    }

    it('gives its players to whoever joins, in order, and keeps everything else', () => {
        const save = createSave();
        const game = createGame(content, 'hero', () => 1, strictHost, undefined, save);
        const [first, second, third] = [join(game, 'a'), join(game, 'b'), join(game)];

        expect(game.world.tick).toBe(500);
        const [hero, ghost] = save.actors.filter(({ kind }) => kind !== 'wolf') as [Actor, Actor];
        expect(actorOf(game, first)).toMatchObject({
            kind: 'hero',
            position: { x: 3, y: -2 },
            health: 4,
            buffs: { blessed: { stacks: 1, ticksLeft: Infinity } },
            inventory: hero.inventory,
        });
        expect(actorOf(game, second)).toMatchObject({
            kind: 'ghost',
            position: { x: -5, y: 1 },
            health: 7,
        });
        expect(actorOf(game, second).inventory).toEqual(ghost.inventory);
        // There are no more saved players, so the third is a new one.
        expect(actorOf(game, third)).toMatchObject({ kind: 'hero', health: 10, buffs: {} });
        const kinds = game.world.actors.map(({ kind }) => kind);
        expect(kinds.toSorted()).toEqual(['ghost', 'hero', 'hero', 'wolf']);
    });

    it('leaves out entities of kinds that are no longer in the game', async () => {
        const save = createSave();
        const position = { x: 4, y: 4 };
        const known = Object.keys(content.entities ?? {}).slice(0, 1);
        for (const kind of ['oldChest', ...known]) spawnEntity(save, { kind, position });
        const game = createGame(content, 'hero', () => 1, strictHost, undefined, save);
        const first = join(game, 'a');
        actorOf(game, first).position = { ...position };
        await game.tick();
        expect(game.world.plainEntities.map(({ kind }) => kind)).toEqual(known);
    });

    it('starts over from the save once everyone has left', async () => {
        const save = createSave();
        const game = createGame(content, 'hero', () => 1, strictHost, undefined, save);
        const [first, second] = [join(game, 'a'), join(game, 'b')];
        for (let i = 0; i < 5; i++) await game.tick();
        actorOf(game, first).health = 1;
        expect(game.world.tick).toBe(505);

        first.leave();
        second.leave();
        // Even the same player starts again, rather than going on where they left.
        const again = join(game, 'a');
        expect(game.world.tick).toBe(500);
        expect(actorOf(game, again)).toMatchObject({ kind: 'hero', health: 4 });
        expect(game.world.actors.map(({ kind }) => kind).toSorted()).toEqual(['hero', 'wolf']);
        // The save itself is never changed.
        expect(save.tick).toBe(500);
        expect(save.actors).toHaveLength(3);
    });

    it('lets a player who refreshes come back to it while others are still there', async () => {
        const game = createGame(content, 'hero', () => 1, strictHost, undefined, createSave());
        const [first, second] = [join(game, 'a'), join(game, 'b')];
        actorOf(game, second).health = 2;
        second.leave();
        await game.tick();
        const back = join(game, 'b');
        expect(actorOf(game, back)).toMatchObject({ kind: 'ghost', health: 2 });
        expect(actorOf(game, first).kind).toBe('hero');
    });
});
