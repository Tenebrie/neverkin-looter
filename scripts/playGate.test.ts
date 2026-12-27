import { X509Certificate } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { get } from 'node:http';
import { get as getSecurely } from 'node:https';
import type { AddressInfo, Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import { isOwnPage } from '../src/server/webSocketServer.ts';
import type { Certificate } from './playCertificate.ts';
import { getCertificate } from './playCertificate.ts';
import { createGate } from './playGate.ts';

let folder: string;
let certificate: Certificate;
let game: WebSocketServer;
const gates: Server[] = [];

const getPort = (server: { address(): unknown }) => (server.address() as AddressInfo).port;

async function open(options: Partial<Parameters<typeof createGate>[0]> = {}) {
    const gate = createGate({
        onRequest: (_, response) => response.end('the game'),
        getServerPort: () => getPort(game),
        ...options,
    });
    gates.push(gate);
    gate.listen(0, '127.0.0.1');
    await once(gate, 'listening');
    return `127.0.0.1:${getPort(gate)}`;
}

const read = (url: string) =>
    new Promise<string>((resolve, reject) => {
        const request = url.startsWith('https')
            ? getSecurely(url, { rejectUnauthorized: false, agent: false })
            : get(url, { agent: false });
        request.on('error', reject).on('response', (response) => {
            let text = '';
            response.on('data', (part: Buffer) => (text += part.toString()));
            response.on('end', () => resolve(text));
        });
    });

/** What the game's server answers, which is what it was sent and the address it was asked at. */
async function talk(url: string, text: string) {
    const socket = new WebSocket(url, { rejectUnauthorized: false });
    await once(socket, 'open');
    socket.send(text);
    const [answer] = (await once(socket, 'message')) as [Buffer];
    socket.close();
    return answer.toString();
}

beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), 'gate-'));
    certificate = getCertificate(folder, ['192.0.2.7']);
    game = new WebSocketServer({ host: 'localhost', port: 0 });
    game.on('connection', (socket, { url }) =>
        socket.on('message', (data: Buffer) => socket.send(`${url} ${data.toString()}`)),
    );
    await once(game, 'listening');
});
afterAll(() => {
    for (const gate of gates) gate.close();
    game.close();
    rmSync(folder, { recursive: true, force: true });
});

it('makes a certificate for the addresses of this computer once, and keeps it', () => {
    const { subjectAltName } = new X509Certificate(certificate.cert);
    expect(subjectAltName).toContain('192.0.2.7');
    expect(subjectAltName).toContain('localhost');
    expect(getCertificate(folder, ['192.0.2.8'])).toEqual(certificate);
    expect(statSync(join(folder, 'key.pem')).mode & 0o077).toBe(0);
});

it('serves the page and the game at one port, over http and https', async () => {
    const at = await open({ certificate });
    expect(await read(`http://${at}/`)).toBe('the game');
    expect(await read(`https://${at}/`)).toBe('the game');
    const long = 'x'.repeat(200_000);
    expect(await talk(`ws://${at}/?player=me`, long)).toBe(`/?player=me ${long}`);
    expect(await talk(`wss://${at}/?player=me`, long)).toBe(`/?player=me ${long}`);
});

it('passes on where a page is from, by which the game tells its own from those of other websites', async () => {
    const at = await open({ certificate });
    const port = at.split(':')[1];
    const ask = async (origin: string) => {
        const asked = once(game, 'connection') as Promise<[unknown, IncomingMessage]>;
        const headers = { host: `192.0.2.7:${port}` };
        const socket = new WebSocket(`wss://${at}/`, {
            rejectUnauthorized: false,
            origin,
            headers,
        });
        const [, request] = await asked;
        if (socket.readyState !== socket.OPEN) await once(socket, 'open');
        socket.close();
        return isOwnPage(request.headers);
    };
    expect(await ask(`https://192.0.2.7:${port}`)).toBe(true);
    expect(await ask('https://example.com')).toBe(false);
});

it('sends those on other computers on to https, with who they are', async () => {
    const at = await open({ certificate, isTrusted: () => false });
    const page = await read(`http://${at}/`);
    expect(page).toContain("'https://' + location.host");
    expect(page).toContain('#player=');
    expect(await read(`https://${at}/`)).toBe('the game');
});

it('only speaks http without a certificate', async () => {
    const at = await open({ isTrusted: () => false });
    expect(await read(`http://${at}/`)).toBe('the game');
    expect(await talk(`ws://${at}/`, 'hello')).toBe('/ hello');
    await expect(read(`https://${at}/`)).rejects.toThrow();
});
