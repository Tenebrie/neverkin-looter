import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { content } from '../../src/content/gameContent.ts';
import type { Connection } from '../../src/net/connection.ts';
import type { ServerMessage } from '../../src/net/protocol.ts';
import type { Game } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import { createAnalyticsLog } from '../../src/server/analyticsLog.ts';
import { TICK_RATE } from '../../src/sim/config.ts';
import { strictHost } from '../support/host.ts';

let folder: string;
beforeEach(() => (folder = mkdtempSync(join(tmpdir(), 'analytics-'))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

interface Line {
    type: string;
    id?: number;
    source?: number;
    [field: string]: unknown;
}
const readLines = (): Line[] =>
    readdirSync(folder).flatMap((name) =>
        readFileSync(join(folder, name), 'utf8')
            .trim()
            .split('\n')
            .map((line) => JSON.parse(line) as Line),
    );

function connect(game: Game, key: string) {
    let receive: (data: string) => void = () => {};
    let playerId: number | undefined;
    const connection: Connection = {
        send(data) {
            if (typeof data !== 'string') return;
            const message = JSON.parse(data) as ServerMessage;
            if (message.type === 'welcome') playerId = message.playerId;
        },
        close() {},
        onMessage: (handler) => (receive = handler),
        onClose() {},
    };
    game.join(connection, key);
    const send = (message: unknown) => receive(JSON.stringify(message));
    const character = { name: key, class: 'warden', body: 'human', gender: 'female' };
    send({ type: 'create', character });
    let seq = 0;
    return {
        id: () => playerId,
        send,
        say: (line: string) => send({ type: 'command', id: 1, line, aim: { x: 2, y: 0 } }),
        pickUp: (drop: number) =>
            send({
                ...{ type: 'input', seq: ++seq },
                input: {
                    ...{ move: { x: 0, y: 0 }, aim: { x: 2, y: 0 } },
                    item: { type: 'pickUp', drop },
                },
            }),
        play: (skill?: number) =>
            send({
                ...{ type: 'input', seq: ++seq },
                input: { move: { x: 0, y: 0 }, aim: { x: 2, y: 0 }, ...(skill === 0 && { skill }) },
            }),
    };
}

it('records those who want it, and nothing of those who don’t', async () => {
    const monitor = {
        ...{ record() {}, report() {} },
        analytics: createAnalyticsLog(folder, 'abc'),
    };
    const game = createGame(content, undefined, Date.now, strictHost, monitor, undefined, {});
    const [me, friend] = [connect(game, 'me'), connect(game, 'friend')];
    const playOn = async (seconds: number) => {
        for (let tick = 0; tick < seconds * TICK_RATE; tick++) {
            me.play(0);
            friend.play(0);
            await game.tick();
        }
    };
    await playOn(1);
    expect(readdirSync(folder)).toEqual([]);

    me.say('analytics');
    me.say('give tidewardensSabre');
    await playOn(4);
    const lines = readLines();
    const count = (type: string) => lines.filter((line) => line.type === type).length;
    expect(lines[0]).toMatchObject({ type: 'begin', commit: 'abc' });
    expect(count('gear')).toBeGreaterThan(0);
    expect(count('state')).toBeGreaterThan(2);
    expect(count('skill')).toBeGreaterThan(0);
    // The key was held all the time, which is one press.
    expect(count('press')).toBe(1);
    expect(lines).toContainEqual(expect.objectContaining({ type: 'bag', id: me.id() }));
    const told = lines.flatMap(({ id, actor, type }) => (type === 'met' ? [] : [id ?? actor]));
    expect(told).not.toContain(friend.id());

    // What they read about, and what became of what fell for them.
    const { x, y } = game.world.actors.find(({ id }) => id === me.id())?.position ?? { x: 0, y: 0 };
    const createDrop = (id: number, owner?: number) => ({
        ...{ id: 9000 + id, item: { id, kind: 'tidewardensSabre' }, position: { x, y } },
        ...{ from: { x, y }, droppedAt: 0, ...(owner !== undefined && { owner, freeAt: 1e9 }) },
    });
    const drops = [createDrop(8001), createDrop(8002, me.id()), createDrop(8003, friend.id())];
    game.world.drops = [...game.world.drops, ...drops];
    await playOn(0.1);
    me.send({
        type: 'attention',
        attention: { activities: { stand: 1 }, read: { 8001: 0.4 }, seen: { 8001: 1, 8002: 1 } },
    });
    // Broken ones and those of others are not kept.
    me.send({ type: 'attention', attention: { activities: { dance: 1 }, read: {}, seen: {} } });
    friend.send({ type: 'attention', attention: { activities: { walk: 1 }, read: {}, seen: {} } });
    me.pickUp(17001);
    await playOn(0.1);
    const states = () => readLines().filter(({ type }) => type === 'state');
    expect(states().at(-1)).toMatchObject({ rift: null, difficulty: null });
    me.say('rift 2 --difficulty hard');
    await playOn(1.1);
    expect(states().at(-1)).toMatchObject({ rift: 2, difficulty: 'hard' });
    // Nothing of what someone only tries out.
    me.say('gym');
    await playOn(0.1);
    const tried = readLines().length;
    await playOn(4);
    expect(
        readLines()
            .slice(tried)
            .map(({ type }) => type),
    ).not.toContain('state');
    me.say('home');
    await playOn(0.1);
    // As when a rift closes.
    game.world.drops = [];
    game.world.riftsClosed = (game.world.riftsClosed ?? 0) + 1;
    await playOn(1.1);
    const later = readLines();
    const about = (type: string) => later.filter((line) => line.type === type);
    expect(about('attention')).toMatchObject([
        { id: me.id(), read: { 8001: 0.4 }, seen: { 8001: 1, 8002: 1 } },
    ]);
    const fell = about('drop').map(({ item }) => (item as { id: number }).id);
    expect(fell).toEqual(expect.arrayContaining([8001, 8002]));
    expect(fell).not.toContain(8003);
    expect(about('dropGone')).toEqual(
        expect.arrayContaining([
            expect.objectContaining({ item: 8001, became: 'picked', by: me.id() }),
            expect.objectContaining({ item: 8002, became: 'left' }),
        ]),
    );

    me.say('analytics off');
    const before = readLines().length;
    await playOn(3);
    expect(readLines()).toHaveLength(before);
});

it('goes on for the same player in a new world, and still not for others', async () => {
    const monitor = {
        ...{ record() {}, report() {} },
        analytics: createAnalyticsLog(folder, 'abc'),
    };
    const game = createGame(content, undefined, Date.now, strictHost, monitor, undefined, {});
    const [friend, me] = [connect(game, 'friend'), connect(game, 'me')];
    const playOn = async (seconds: number) => {
        for (let tick = 0; tick < seconds * TICK_RATE; tick++) {
            me.play(0);
            friend.play(0);
            await game.tick();
        }
    };
    const getAccount = (id: number | undefined) =>
        game.world.actors.find((actor) => actor.id === id)?.account;
    me.say('analytics');
    await playOn(1.1);
    const [before, account] = [readLines().length, getAccount(me.id())];

    me.say('reset');
    await playOn(2.1);
    expect(getAccount(me.id())).not.toBe(account);
    const added = readLines().slice(before);
    expect(added).toContainEqual(
        expect.objectContaining({ type: 'begin', account: getAccount(me.id()) }),
    );
    const ids = added.flatMap(({ type, id }) => (type === 'state' ? [id] : []));
    expect(ids.length).toBeGreaterThan(1);
    expect(new Set(ids)).toEqual(new Set([me.id()]));

    // Once it is off, no new world brings it back.
    me.say('analytics off');
    me.say('reset');
    const after = readLines().length;
    await playOn(2.1);
    expect(readLines()).toHaveLength(after);
});

it('deletes the oldest files once they take too much, and nothing else', () => {
    for (const day of ['01', '02', '03'])
        writeFileSync(join(folder, `2026-01-${day}T10-00-00.jsonl`), 'x'.repeat(40));
    writeFileSync(join(folder, 'notes.md'), 'x'.repeat(500));
    const start = () => new Date('2026-01-04T10:00:00Z');
    createAnalyticsLog(folder, undefined, start, 100).follow(1, true);
    expect(readdirSync(folder).sort()).toEqual([
        '2026-01-02T10-00-00.jsonl',
        '2026-01-03T10-00-00.jsonl',
        '2026-01-04T10-00-00.jsonl',
        'notes.md',
    ]);
});
