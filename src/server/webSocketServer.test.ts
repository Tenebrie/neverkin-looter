import { once } from 'node:events';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import type { Connection } from '../net/connection.ts';
import { TICK_RATE } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import type { Game } from './game.ts';
import { createGame } from './game.ts';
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

it('lets nobody in from the page of another website', async () => {
    const url = `ws://127.0.0.1:${server.port}/`;
    const stranger = new WebSocket(url, { origin: 'https://example.com' });
    stranger.on('error', () => {});
    await once(stranger, 'close');
    expect(joined).toHaveLength(0);
    const own = new WebSocket(url, { origin: 'http://localhost:3000' });
    await once(own, 'open');
    expect(joined).toHaveLength(1);
});

it('goes on after a tick that throws, and says so', async () => {
    const printed = vi.spyOn(console, 'error').mockImplementation(() => {});
    let ticks = 0;
    const failing = {
        speed: 1,
        skip() {},
        tick: () => (++ticks <= 3 ? Promise.reject(new Error('broken')) : Promise.resolve()),
    } as unknown as Game;
    const other = await serve(failing, '127.0.0.1', 0);
    try {
        await vi.waitFor(() => expect(ticks).toBeGreaterThan(10));
        // Once, however often it happens.
        expect(printed).toHaveBeenCalledOnce();
        expect(String(printed.mock.calls[0]?.[1])).toContain('broken');
    } finally {
        await other.close();
        printed.mockRestore();
    }
});

it('goes on after messages and addresses that nobody should send', async () => {
    const slot = { at: { x: 0, y: 0 }, size: { width: 1, height: 1 }, label: '', takes: 'head' };
    const content: Content = {
        room: { width: 40, height: 40 },
        actors: {
            hero: {
                ...{ team: 'players', radius: 0.5, moveSpeed: 5, acceleration: 50 },
                ...{ maxHealth: 10, skills: [] },
                body: { slots: [{ ...slot, name: 'head' }], size: { width: 1, height: 1 } },
            },
        },
        skills: {},
    };
    const errors: unknown[] = [];
    const host = { onError: (error: unknown) => errors.push(error) };
    const game = createGame(content, 'hero', () => 1, host);
    const other = await serve(game, '127.0.0.1', 0);
    try {
        const socket = new WebSocket(`ws://127.0.0.1:${other.port}//?player=me`);
        await once(socket, 'open');
        const still = { x: 0, y: 0 };
        const item = { type: 'unequip', slot: 'constructor' };
        const input = { move: still, aim: still, item };
        socket.send(JSON.stringify({ type: 'input', seq: 1, input }));
        const { tick } = game.world;
        await vi.waitFor(() => expect(game.world.tick).toBeGreaterThan(tick + 10));
        expect(errors).toEqual([]);
    } finally {
        await other.close();
    }
});

it('ticks as fast as its game wants', async () => {
    let now = 0;
    let ticks = 0;
    const slow = {
        speed: 0.2,
        skip() {},
        tick() {
            ticks++;
            return Promise.resolve();
        },
    } as unknown as Game;
    const other = await serve(slow, '127.0.0.1', 0, undefined, HEARTBEAT_MS, () => now);
    try {
        now = 505;
        await vi.waitFor(() => expect(ticks).toBe(Math.floor(0.505 * 0.2 * TICK_RATE)));
        await new Promise((done) => setTimeout(done, 60));
        expect(ticks).toBe(Math.floor(0.505 * 0.2 * TICK_RATE));
    } finally {
        await other.close();
    }
});

it('goes by the clock it is given', async () => {
    let now = 0;
    let ticks = 0;
    const counting = {
        speed: 1,
        skip() {},
        tick() {
            ticks++;
            return Promise.resolve();
        },
    } as unknown as Game;
    const other = await serve(counting, '127.0.0.1', 0, undefined, HEARTBEAT_MS, () => now);
    try {
        await new Promise((done) => setTimeout(done, 60));
        expect(ticks).toBe(0);
        now = 505;
        await vi.waitFor(() => expect(ticks).toBe(Math.floor(0.505 * TICK_RATE)));
        await new Promise((done) => setTimeout(done, 60));
        expect(ticks).toBe(Math.floor(0.505 * TICK_RATE));
    } finally {
        await other.close();
    }
});
