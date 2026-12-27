import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Connection } from '../../src/net/connection.ts';
import type { ServerMessage } from '../../src/net/protocol.ts';
import type { Game } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import { migrations } from '../../src/server/migrations/allMigrations.ts';
import { createSaveFile } from '../../src/server/saveFile.ts';
import type { Content } from '../../src/sim/content.ts';
import { strictHost } from '../support/host.ts';
import { getSeeds } from '../support/randomRuns.ts';

const look = { color: 0xffffff, light: { color: 0xffffff, intensity: 1, range: 1 } };
const shape = {
    ...{ radius: 0.5, moveSpeed: 5, acceleration: 50, maxHealth: 10, height: 2 },
    ...{ slots: [], size: { width: 6, height: 4 } },
};
const content: Content = {
    room: { width: 40, height: 40 },
    actors: {},
    classes: { mage: { name: 'Mage', team: 'players', skills: [], bodies: ['tall'], look } },
    bodies: { tall: { ...shape, name: 'Tall' } },
    items: { cap: { icon: '', shape: ['#'], name: 'Cap', wornOn: 'head' } },
    skills: {},
    levels: { thresholds: [100, 300], worth: { ordinary: 1, ranks: {} } },
};
const wren = { name: 'Wren', class: 'mage', body: 'tall', gender: 'female' };

let folder: string;
let path: string;
beforeEach(() => {
    folder = mkdtempSync(joinPath(tmpdir(), 'character-visits-'));
    path = joinPath(folder, 'play.json');
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const start = () => {
    const file = createSaveFile(path, { log() {} });
    return createGame(content, undefined, () => 5, strictHost, undefined, undefined, {}, file);
};
interface Saved {
    leftOver: unknown[];
    players: { key: string; characters: Record<string, unknown>[] }[];
}
const readFile = () => JSON.parse(readFileSync(path, 'utf8')) as Saved;
const writeCharacters = (...characters: object[]) =>
    writeFileSync(
        path,
        JSON.stringify({
            migrations: migrations.map(({ name }) => name),
            world: { openRiftLevel: 1, discovered: [], drops: [] },
            players: [{ key: 'me', characters }],
            leftOver: [],
        }),
    );

function connect(game: Game, key: string, page?: string) {
    let receive: (data: string) => void = () => {};
    let onClose = () => {};
    const told: ServerMessage[] = [];
    let isClosed = false;
    const connection: Connection = {
        send(data) {
            if (typeof data === 'string') told.push(JSON.parse(data) as ServerMessage);
        },
        close() {
            if (isClosed) return;
            isClosed = true;
            onClose();
        },
        onMessage: (handler) => (receive = handler),
        onClose: (handler) => (onClose = handler),
    };
    game.join(connection, key, page === undefined ? {} : { page });
    const find = <Type extends ServerMessage['type']>(type: Type) =>
        told.findLast((one): one is Extract<ServerMessage, { type: Type }> => one.type === type);
    return {
        key,
        send: (message: unknown) => receive(JSON.stringify(message)),
        close: () => connection.close(),
        list: () => find('characters')?.list ?? [],
        id: () => find('welcome')?.character,
        actor: () => game.world.actors.find(({ id }) => id === find('welcome')?.playerId),
        isClosed: () => isClosed,
    };
}

it('leaves a damaged entry alone whose id a playable character has too', () => {
    const damaged = { id: 'a', class: 'mage', experience: 200, items: 'damaged' };
    writeCharacters(damaged, { id: 'a', class: 'mage', experience: 50, items: [] });
    const me = connect(start(), 'me');
    me.send({ type: 'play', id: 'a' });
    me.close();
    const { characters = [] } = readFile().players[0] ?? {};
    expect(characters[0]).toEqual(damaged);
    expect(characters).toHaveLength(2);
});

it('does not add the same odd part to what is left over each time a character is played', () => {
    writeCharacters({ id: 'a', class: 'mage', gender: 'robot', experience: 0, items: [] });
    for (let run = 0; run < 4; run++) {
        const me = connect(start(), 'me');
        me.send({ type: 'play', id: 'a' });
        me.close();
    }
    expect(readFile().leftOver).toHaveLength(1);
});

/** Everything that is saved, whoever has it, over random visits, take-overs and restarts. */
it('loses and doubles nothing in random visits', async () => {
    for (const seed of getSeeds(10)) {
        rmSync(path, { force: true });
        rmSync(joinPath(folder, 'play'), { recursive: true, force: true });
        let state = seed * 7919;
        const roll = (below: number) => {
            state = (state * 1103515245 + 12345) % 2147483648;
            return Math.floor((state / 2147483648) * below);
        };
        let game = start();
        const story: string[] = [];
        let people: ReturnType<typeof connect>[] = [];
        /** By id: whose it is, its name and its experience. */
        const known = new Map<string, { key: string; name: string; experience: number }>();
        const items = new Set<string>();
        let count = 0;
        const pages = ['p', 'q', 'r', undefined];
        for (let step = 0; step < 150; step++) {
            people = people.filter((one) => !one.isClosed());
            const one = people[roll(Math.max(1, people.length))];
            const action = roll(12);
            const pending = roll(3) === 0 ? game.tick() : undefined;
            story.push(`${action}${pending ? 't' : ''}`);
            const name = `n${count++}`;
            if (action <= 2) {
                people.push(
                    connect(game, roll(8) === 0 ? `k${count}` : `k${roll(3)}`, pages[roll(4)]),
                );
            } else if (action <= 4 && one) {
                const id = one.list()[roll(Math.max(1, one.list().length))]?.id;
                one.send({ type: 'play', id });
                if (roll(3) === 0) one.close();
            } else if (action === 5 && one) {
                one.send({ type: 'create', character: { ...wren, name } });
                if (roll(3) === 0) one.close();
            } else if (action === 6 && one) one.close();
            await pending;
            const player = people.find((other) => other.actor() && !other.isClosed());
            const actor = player?.actor();
            const id = player?.id();
            if (actor && id !== undefined && action >= 7 && action <= 9) {
                const bag = actor.inventory?.bag ?? [];
                const free = Array.from({ length: 24 }, (_, at) => ({
                    x: at % 6,
                    y: Math.floor(at / 6),
                }));
                const spot = free.find(({ x, y }) => !bag.some((b) => b.x === x && b.y === y));
                if (action === 7 && spot) {
                    const item = { id: game.world.nextId++, kind: 'cap', name };
                    actor.inventory = {
                        ...{ worn: {}, ...actor.inventory },
                        bag: [...bag, { item, ...spot, turns: 0 }],
                    };
                    items.add(name);
                    actor.experience = count;
                    const mine = known.get(id);
                    if (mine) mine.experience = count;
                } else if (action === 8 && bag[0])
                    player?.send({
                        ...{ type: 'input', seq: count },
                        input: {
                            ...{ move: { x: 0, y: 0 }, aim: { x: 1, y: 0 } },
                            item: { type: 'take', item: bag[0].item.id },
                        },
                    });
                else if (action === 9)
                    player?.send({
                        ...{ type: 'input', seq: count },
                        input: {
                            move: { x: 0, y: 0 },
                            aim: { x: 1, y: 0 },
                            item: { type: 'drop', towards: { x: 20, y: 0 } },
                        },
                    });
                await game.tick();
            }
            for (const other of people) {
                const its = other.actor();
                const own = other.id();
                if (!its || own === undefined || other.isClosed() || known.has(own)) continue;
                known.set(own, {
                    ...{ key: other.key, name: its.name ?? '', experience: its.experience ?? 0 },
                });
            }
            game.save();
            if (action === 11 && roll(3) === 0) {
                game = start();
                people = [];
            }
            if (known.size === 0) continue;
            const text = readFileSync(path, 'utf8');
            const saved = new Map(
                readFile().players.flatMap(({ key, characters }) =>
                    characters.map((c) => [
                        c.id as string,
                        { key, name: c.name, experience: c.experience },
                    ]),
                ),
            );
            const where = `seed ${seed}: ${story.join(' ')}`;
            for (const [id, expected] of known) expect(saved.get(id), where).toEqual(expected);
            for (const item of items)
                expect(text.split(`"name": "${item}"`).length - 1, `${item}, ${where}`).toBe(1);
            const ids = game.world.actors.map((actor) => actor.id);
            expect(new Set(ids).size, where).toBe(ids.length);
            const playing = people.filter((other) => !other.isClosed() && other.actor());
            expect(game.world.actors.length, where).toBe(playing.length);
            expect(new Set(playing.map((other) => other.id())).size, where).toBe(playing.length);
        }
    }
});
