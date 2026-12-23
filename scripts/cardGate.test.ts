import { once } from 'node:events';
import type { Server } from 'node:http';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import { createCardGate, isForCards, toCardAddress } from './cardGate.ts';
import { createGate } from './playGate.ts';

const servers: Server[] = [];
let page: string;

const listen = async (server: Server | ReturnType<typeof createGate>) => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    servers.push(server as Server);
    return (server.address() as AddressInfo).port;
};

beforeAll(async () => {
    const cards = createServer((request, response) => {
        let body = '';
        request.on('data', (part: Buffer) => (body += part.toString()));
        request.on('end', () => {
            response.setHeader('set-cookie', ['playerToken=x; HttpOnly']);
            response.end(`${request.method} ${request.url} ${request.headers.cookie} ${body}`);
        });
    });
    new WebSocketServer({ server: cards }).on('connection', (socket, { url, headers }) =>
        socket.on('message', (data: Buffer) =>
            socket.send(`${url} ${headers.cookie} ${data.toString()}`),
        ),
    );
    const port = await listen(cards);
    const gate = createGate({
        onRequest: (_, response) => response.end('the game'),
        getServerPort: () => 1,
        cards: createCardGate(() => port),
    });
    page = `127.0.0.1:${await listen(gate)}`;
});
afterAll(() => {
    for (const server of servers) server.close();
});

it('passes requests on to the card game, with who asks, and everything else to ours', async () => {
    const headers = { cookie: 'playerToken=x' };
    const answer = await fetch(`http://${page}/cards/api/games?a=1`, {
        ...{ method: 'POST', body: 'deal', headers },
    });
    expect(await answer.text()).toBe('POST /api/games?a=1 playerToken=x deal');
    expect(answer.headers.get('set-cookie')).toContain('playerToken=x');
    expect(await (await fetch(`http://${page}/cardsharp`)).text()).toBe('the game');
});

it('passes WebSockets on', async () => {
    const headers = { cookie: 'playerToken=x' };
    const socket = new WebSocket(`ws://${page}/cards/api/game/7`, { headers });
    await once(socket, 'open');
    socket.send('hi');
    const [answer] = (await once(socket, 'message')) as [Buffer];
    socket.close();
    expect(answer.toString()).toBe('/api/game/7 playerToken=x hi');
});

it('keeps players out of what is for whoever runs it, however they write it', async () => {
    for (const path of ['api/admin/players', 'API/Admin', 'api/%61dmin/games', '/api/dev/cards'])
        expect((await fetch(`http://${page}/cards/${path}`)).status).toBe(404);
    expect(toCardAddress('/cards/api/%')).toBeUndefined();
    expect(toCardAddress('/cards/api/administer')).toBe('/api/administer');
});

it.each([
    '/cards/api\\admin/players#',
    '/cards/api\\dev/cards#',
    '/cards/\\api/admin/players#',
    '/cards//api/admin/players',
    '/cards/api//admin/players',
    '/cards/api/x/../admin/players',
    '/cards/./api/admin/players',
    '/cards/%2e/api/admin/players',
    '/cards/api/admin;x/players',
    '/cards/api/admin?#',
    '/cards/api/admin%2fplayers',
    '/cards/api%5cadmin',
])('refuses its tools as %s, which only a raw request can ask for', (path) => {
    expect(toCardAddress(path)).toBeUndefined();
});

it('ends an answer that the card game breaks off', async () => {
    const cards = createServer((_, response) => {
        response.writeHead(200, { 'content-length': '100' });
        response.write('half');
        setTimeout(() => response.destroy(), 20);
    });
    const port = await listen(cards);
    const gate = await listen(createServer(createCardGate(() => port).answer));
    const answer = await fetch(`http://127.0.0.1:${gate}/cards/health`);
    await expect(answer.text()).rejects.toThrow();
});

it('knows its own addresses', () => {
    expect(['/cards', '/cards/', '/cards?player=Ada', '/cards/a'].every(isForCards)).toBe(true);
    expect(['/', '/card', '/cardsharp', undefined].some(isForCards)).toBe(false);
});

it('is missing without the card game', async () => {
    const port = await listen(createServer(createCardGate(() => undefined).answer));
    expect((await fetch(`http://127.0.0.1:${port}/cards/health`)).status).toBe(404);
});
