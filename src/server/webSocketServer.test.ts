import { once } from 'node:events';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import type { Connection } from '../net/connection.ts';
import type { Game } from './game.ts';
import type { RunningServer } from './webSocketServer.ts';
import { serve } from './webSocketServer.ts';

const HEARTBEAT_MS = 20;

let server: RunningServer;
let joined: { connection: Connection; from: unknown; closed: () => void; alive: () => void }[];
beforeEach(async () => {
    joined = [];
    const game = {
        tick: () => Promise.resolve(),
        skip() {},
        join(connection: Connection, _key?: string, from?: object) {
            const [closed, alive] = [vi.fn(), vi.fn()];
            connection.onClose(closed);
            connection.onAlive?.(alive);
            joined.push({ connection, from, closed, alive });
        },
    } as unknown as Game;
    server = await serve(game, '127.0.0.1', 0, undefined, HEARTBEAT_MS);
});
afterEach(() => server.close());

it('drops a connection that no longer answers, and keeps one that says nothing by itself', async () => {
    const url = `ws://127.0.0.1:${server.port}/`;
    // Browsers answer without the page, as this one does.
    const quiet = new WebSocket(`${url}?player=me&page=one&window=2`);
    await once(quiet, 'open');
    const lost = new WebSocket(`${url}?player=me&window=9`, { autoPong: false });
    await once(lost, 'open');
    await vi.waitFor(() => expect(joined[1]?.closed).toHaveBeenCalled());
    await new Promise((done) => setTimeout(done, HEARTBEAT_MS * 6));
    expect(joined[0]?.closed).not.toHaveBeenCalled();
    expect(joined[0]?.alive).toHaveBeenCalled();
    expect(joined[1]?.alive).not.toHaveBeenCalled();
    expect(joined.map(({ from }) => from)).toEqual([{ page: 'one', window: 2 }, {}]);
});
