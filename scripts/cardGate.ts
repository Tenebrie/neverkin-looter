import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, request as sendRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import { pipeline } from 'node:stream';
import { passSocketOn } from './passSocketOn.ts';

// The way to the card game, which is a server of its own. Players reach it at the address of our game, as
// a page over https may not show one over http, and so that nobody needs to know another port.

const PREFIX = '/cards';
/** Its tools for whoever runs it. Nobody who plays needs them, and its first admin is no secret. */
const PRIVATE = /^[\\/]+api[\\/]+(admin|dev)(?![a-z])/i;

/**
 * The address within the card game, tidied up, so that what we look at is exactly what the card game gets:
 * servers read odd ones, such as with a backslash, in different ways. Undefined for what isn't its own, or isn't
 * for players.
 */
export function toCardAddress(url = '/'): string | undefined {
    if (url !== PREFIX && !url.startsWith(`${PREFIX}/`)) return undefined;
    try {
        const { pathname, search } = new URL(`http://cards${url.slice(PREFIX.length)}`);
        return PRIVATE.test(decodeURIComponent(pathname)) ? undefined : pathname + search;
    } catch {
        return undefined;
    }
}

export const isForCards = (url = '/'): boolean => /^\/cards(?=[/?]|$)/.test(url);

export interface CardGate {
    answer: (request: IncomingMessage, response: ServerResponse) => void;
    passOn: (request: IncomingMessage, socket: Duplex, head: Buffer) => void;
}

/** Without a port, there is no card game, and everything about it is missing. */
export function createCardGate(getPort: () => number | undefined): CardGate {
    return {
        answer(request, response) {
            const [port, path] = [getPort(), toCardAddress(request.url)];
            if (port === undefined || path === undefined) return void response.writeHead(404).end();
            const { method } = request;
            // The card game counts how much everyone asks for, and would take us all for one.
            const headers = {
                ...request.headers,
                'x-forwarded-for': request.socket.remoteAddress,
            };
            const passed = sendRequest(
                { host: '127.0.0.1', port, path, method, headers },
                (answer) => {
                    response.writeHead(answer.statusCode ?? 502, answer.headers);
                    // Also ends it when the card game breaks off.
                    pipeline(answer, response, () => {});
                },
            );
            passed.on('error', () => {
                if (!response.headersSent) response.writeHead(502);
                response.end();
            });
            response.on('close', () => passed.destroy());
            request.pipe(passed);
        },
        passOn(request, socket, head) {
            const [port, path] = [getPort(), toCardAddress(request.url)];
            if (port === undefined || path === undefined) return void socket.destroy();
            passSocketOn(request, socket, head, { host: '127.0.0.1', port, path });
        },
    };
}

/** For the dev server, which can only pass on to another server. Resolves to its port. */
export function serveCardGate(gate: CardGate): Promise<{ port: number; close: () => void }> {
    const server = createServer(gate.answer).on('upgrade', gate.passOn);
    return new Promise((resolve, reject) => {
        server.once('error', reject).listen(0, '127.0.0.1', () => {
            const { port } = server.address() as AddressInfo;
            resolve({ port, close: () => server.close() });
        });
    });
}
