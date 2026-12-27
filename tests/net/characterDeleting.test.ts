import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Connection } from '../../src/net/connection.ts';
import type { ServerMessage } from '../../src/net/protocol.ts';
import type { Game } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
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
    folder = mkdtempSync(joinPath(tmpdir(), 'character-deleting-'));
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

const named = () => joinPath(folder, 'play/named');
const listCopies = () => (existsSync(named()) ? readdirSync(named()) : []);
/** By id: whose a character is, and everything that is saved about it. */
const describeCharacters = (text: string) =>
    new Map<string, Record<string, unknown>>(
        (JSON.parse(text) as Saved).players.flatMap(({ key, characters }) =>
            characters.map((one) => [one.id as string, { key, ...one }] as const),
        ),
    );
const itemsIn = (text: string) => (text.match(/"name": "i\d+"/g) ?? []).sort();

it.each([
    // Such as another server, or someone who edits it. Nobody has noticed yet.
    ['has been changed', () => writeFileSync(path, `${readFileSync(path, 'utf8')} `)],
    ['can not be written', () => chmodSync(folder, 0o500)],
])('does not say that a character is gone when the file %s', (_, breakIt) => {
    const game = start();
    const first = connect(game, 'me');
    first.send({ type: 'create', character: wren });
    const id = first.id() ?? '';
    first.close();
    const me = connect(game, 'me');
    mkdirSync(named(), { recursive: true });
    breakIt();
    me.send({ type: 'delete', id });
    chmodSync(folder, 0o700);
    // As the server would after a restart.
    const isBack = connect(start(), 'me').list().length > 0;
    expect(isBack).toBe(me.list().length > 0);
});

it('tells a waiting window after a reset which characters are still there', () => {
    const game = start();
    const player = connect(game, 'me');
    player.send({ type: 'create', character: wren });
    const waiting = connect(game, 'me');
    expect(waiting.list()).toMatchObject([{ id: player.id(), isPlayed: true }]);
    player.send({ type: 'command', id: 1, line: 'reset', aim: { x: 0, y: 0 } });
    expect(player.actor()).toBeDefined();
    expect(waiting.list()).toMatchObject([{ id: player.id(), isPlayed: true }]);
});

it('deletes only what was meant, and keeps a copy of it, in random visits', async () => {
    const done = { deleted: 0, loaded: 0, reset: 0, restarted: 0, withItems: 0 };
    for (const seed of getSeeds(10)) {
        rmSync(path, { force: true });
        rmSync(joinPath(folder, 'play'), { recursive: true, force: true });
        let state = seed * 7919;
        const roll = (below: number) => {
            state = (state * 1103515245 + 12345) % 2147483648;
            return Math.floor((state / 2147483648) * below);
        };
        let game = start();
        let people: ReturnType<typeof connect>[] = [];
        const story: string[] = [];
        const pages = ['p', 'q', 'r', undefined];
        for (let step = 0; step < 150; step++) {
            people = people.filter((one) => !one.isClosed());
            const one = people[roll(Math.max(1, people.length))];
            const player = people.find((other) => other.actor());
            const action = roll(14);
            const id = one?.list()[roll(Math.max(1, one.list().length))]?.id;
            const where = () => `seed ${seed}: ${story.join(' ')}`;
            story.push(`${action}`);
            if (action <= 2) people.push(connect(game, `k${roll(2)}`, pages[roll(4)]));
            else if (action <= 4) one?.send({ type: 'play', id });
            else if (action === 5)
                one?.send({ type: 'create', character: { ...wren, name: `n${step}` } });
            else if (action === 6) one?.close();
            else if (action <= 8 && player) {
                const actor = player.actor();
                const bag = actor?.inventory?.bag ?? [];
                const at = Array.from({ length: 24 }, (_, n) => ({
                    x: n % 6,
                    y: Math.floor(n / 6),
                }));
                const spot = at.find(({ x, y }) => !bag.some((b) => b.x === x && b.y === y));
                if (actor && spot) {
                    const item = { id: game.world.nextId++, kind: 'cap', name: `i${step}` };
                    actor.inventory = {
                        ...{ worn: {}, ...actor.inventory },
                        bag: [...bag, { item, ...spot, turns: 0 }],
                    };
                    actor.experience = step + 1;
                }
                // Not saved by hand: whoever leaves at once must still have it in the copy.
                if (roll(2) === 0) player.close();
            } else if (action <= 11 && one && id !== undefined && one.id() === undefined) {
                game.save();
                const before = readFileSync(path, 'utf8');
                const copies = listCopies();
                const wasPlayed = people.some((other) => other.actor() && other.id() === id);
                const pending = roll(2) === 0 ? game.tick() : undefined;
                // Sometimes twice, or together with someone who wants to play it.
                const rival = roll(3) === 0 ? connect(game, one.key) : undefined;
                one.send({ type: 'delete', id });
                if (roll(3) === 0) one.send({ type: 'delete', id });
                if (roll(4) === 0) one.close();
                await pending;
                rival?.send({ type: 'play', id });
                rival?.close();
                game.save();
                const after = describeCharacters(readFileSync(path, 'utf8'));
                const expected = describeCharacters(before);
                const its = expected.get(id);
                const isGone = its !== undefined && !wasPlayed;
                const added = listCopies().filter((name) => !copies.includes(name));
                expect(added.length, where()).toBe(isGone ? 1 : 0);
                if (isGone) {
                    done.deleted++;
                    if ((its.items as unknown[]).length > 0) done.withItems++;
                    const copy = readFileSync(joinPath(named(), added[0] ?? ''), 'utf8');
                    expect(describeCharacters(copy).get(id), where()).toEqual(its);
                    expect(itemsIn(copy), where()).toEqual(itemsIn(before));
                    expected.delete(id);
                }
                expect(after, where()).toEqual(expected);
            } else if (action === 12 && player) {
                const names = listCopies();
                const name = names[roll(Math.max(1, names.length))];
                if (roll(4) === 0) {
                    player.send({ type: 'command', id: 1, line: 'reset', aim: { x: 0, y: 0 } });
                    done.reset++;
                    const own = people.filter((p) => !p.isClosed() && p.actor()).map((p) => p.id());
                    const saved = describeCharacters(readFileSync(path, 'utf8'));
                    expect(new Set(saved.keys()), where()).toEqual(new Set(own));
                } else if (name !== undefined) {
                    const text = readFileSync(joinPath(named(), name), 'utf8');
                    const line = `load "${name.replace('.json', '')}"`;
                    player.send({ type: 'command', id: 1, line, aim: { x: 0, y: 0 } });
                    done.loaded++;
                    const saved = readFileSync(path, 'utf8');
                    const strip = (of: string) =>
                        [...describeCharacters(of)].map(([own, { name: called, experience }]) => [
                            ...[own, called, experience],
                        ]);
                    expect(strip(saved), where()).toEqual(strip(text));
                    expect(itemsIn(saved), where()).toEqual(itemsIn(text));
                }
            } else if (action === 13 && roll(3) === 0) {
                game.save();
                game = start();
                people = [];
                done.restarted++;
            }
            // Every list is what the file has.
            game.save();
            if (!existsSync(path)) continue;
            const saved = describeCharacters(readFileSync(path, 'utf8'));
            for (const other of people) {
                if (other.isClosed() || other.id() !== undefined) continue;
                const own = [...saved]
                    .filter(([, { key }]) => key === other.key)
                    .map(([its]) => its);
                const seen = other.list().map((its) => its.id);
                // Right after a reset, those who play are missing until the list is sent again.
                const isPlayed = (its: string) => people.some((p) => p.actor() && p.id() === its);
                const isLate = !seen.length && own.every(isPlayed);
                if (!isLate) expect(seen, where()).toEqual(own);
            }
            const items = itemsIn(readFileSync(path, 'utf8'));
            expect(new Set(items).size, where()).toBe(items.length);
        }
    }
    for (const count of [done.deleted, done.loaded, done.reset, done.withItems])
        expect(count).toBeGreaterThan(1);
});
