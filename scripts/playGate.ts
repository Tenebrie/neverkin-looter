import type { RequestListener } from 'node:http';
import { createServer as createHttpServer } from 'node:http';
import type { IncomingMessage } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import type { Server, Socket } from 'node:net';
import { connect, createServer } from 'node:net';
import type { Duplex } from 'node:stream';
import type { Certificate } from './playCertificate.ts';

// The one port that players open: the page, and the way to the game's server behind it. With a
// certificate it speaks both http and https there. Browsers only offer WebGPU to pages that they take
// for secure, which are those on this computer and those over https.

/** What the first byte says of someone who wants to speak TLS. */
const TLS_HANDSHAKE = 0x16;

const isOnThisComputer = (address = '') => /^(::1|(::ffff:)?127\.)/.test(address);

/** Where browsers keep who a player is, see `src/client/identity.ts`. */
const PLAYER_STORED_AS = 'entailorment-player';

/**
 * Sends a page on to https. Browsers keep what they store apart for each, so it takes along who the
 * player is. That is behind a `#`, which browsers don't send to anyone.
 */
export const MOVING_PAGE = `<!doctype html><meta charset="utf-8"><title>Entailorment</title><link rel="icon" href="/favicon.svg"><script>
const key = localStorage.getItem('${PLAYER_STORED_AS}');
location.replace('https://' + location.host + location.pathname + location.search + (key ? '#player=' + encodeURIComponent(key) : ''));
</script>`;

/** Run first by the page: connects it to where it came from, and takes in who has moved here. */
export const ARRIVING_SCRIPT = `
window.gameConfig = { server: location.origin.replace(/^http/, 'ws') };
if (location.hash.startsWith('#player=')) {
    if (localStorage.getItem('${PLAYER_STORED_AS}') === null)
        localStorage.setItem('${PLAYER_STORED_AS}', decodeURIComponent(location.hash.slice(8)));
    history.replaceState(null, '', location.pathname + location.search);
}`;

export function createGate({
    onRequest,
    getServerPort,
    certificate,
    isTrusted = ({ remoteAddress }) => isOnThisComputer(remoteAddress),
}: {
    /** Answers with the page and its files. */
    onRequest: RequestListener;
    /** Where the game's server listens, on this computer. */
    getServerPort: () => number;
    /** Without one, there is only http. */
    certificate?: Certificate | undefined;
    /** Who may stay on http. */
    isTrusted?: (socket: Socket) => boolean;
}): Server {
    /** Hands a WebSocket on to the game's server, byte for byte. */
    const passOn = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
        const server = connect(getServerPort(), 'localhost');
        const close = () => {
            server.destroy();
            socket.destroy();
        };
        server.setNoDelay(true);
        request.socket.setNoDelay(true);
        for (const end of [server, socket]) end.on('error', close).on('close', close);
        server.on('connect', () => {
            const headers = [];
            for (let index = 0; index < request.rawHeaders.length; index += 2)
                headers.push(`${request.rawHeaders[index]}: ${request.rawHeaders[index + 1]}`);
            server.write(`GET ${request.url} HTTP/1.1\r\n${headers.join('\r\n')}\r\n\r\n`);
            server.write(head);
            server.pipe(socket).pipe(server);
        });
    };

    const plain = createHttpServer((request, response) => {
        if (!certificate || isTrusted(request.socket)) return void onRequest(request, response);
        const headers = { 'content-type': 'text/html', 'cache-control': 'no-store' };
        response.writeHead(200, headers).end(MOVING_PAGE);
    }).on('upgrade', passOn);
    if (!certificate) return plain;

    const secure = createHttpsServer(certificate, onRequest).on('upgrade', passOn);
    return createServer((socket) => {
        // Someone who leaves again before saying anything.
        socket.on('error', () => socket.destroy());
        socket.once('readable', () => {
            const first = socket.read(1) as Buffer | null;
            if (!first) return void socket.destroy();
            socket.unshift(first);
            (first[0] === TLS_HANDSHAKE ? secure : plain).emit('connection', socket);
        });
    });
}
