import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { WebSocketServer } from 'ws';
import { openWebSocket } from './webSocketClient.ts';

/** A server that greets whoever comes. */
async function startServer(port = 0) {
    const server = new WebSocketServer({ host: 'localhost', port });
    server.on('connection', (socket) => socket.send('hello'));
    await once(server, 'listening');
    return { server, port: (server.address() as AddressInfo).port };
}

/** A port where nobody listens. */
async function findFreePort(): Promise<number> {
    const { server, port } = await startServer();
    server.close();
    await once(server, 'close');
    return port;
}

it('connects once the server is there, without failing before', async () => {
    const port = await findFreePort();
    const heard: string[] = [];
    const connection = openWebSocket(`ws://localhost:${port}/?player=1`, 5);
    connection.onClose(() => heard.push('closed'));
    const greeted = new Promise<void>((resolve) => {
        connection.onMessage((data) => {
            heard.push(data as string);
            resolve();
        });
    });
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(heard).toEqual([]);
    const { server } = await startServer(port);
    await greeted;
    expect(heard).toEqual(['hello']);
    connection.close();
    server.close();
});

it('stays away if it was closed while it waited', async () => {
    const port = await findFreePort();
    openWebSocket(`ws://localhost:${port}`, 5).close();
    const { server } = await startServer(port);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(server.clients.size).toBe(0);
    server.close();
});
