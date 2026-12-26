import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { content } from '../../src/content/gameContent.ts';
import type { Connection } from '../../src/net/connection.ts';
import type { ServerMessage } from '../../src/net/protocol.ts';
import type { Game } from '../../src/server/game.ts';
import { createGame } from '../../src/server/game.ts';
import { createSessionLog } from '../../src/server/sessionLog.ts';
import { TICK_RATE } from '../../src/sim/config.ts';
import { strictHost } from '../support/host.ts';

let folder: string;
beforeEach(() => (folder = mkdtempSync(join(tmpdir(), 'sessions-'))));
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
    const character = { name: key, class: 'sentinel', body: 'human', gender: 'female' };
    send({ type: 'create', character });
    let seq = 0;
    return {
        id: () => playerId,
        say: (line: string) => send({ type: 'command', id: 1, line, aim: { x: 2, y: 0 } }),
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
        sessions: createSessionLog(folder, 'abc'),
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

    me.say('record');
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

    me.say('record off');
    const before = readLines().length;
    await playOn(3);
    expect(readLines()).toHaveLength(before);
});
