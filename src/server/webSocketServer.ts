import { once } from 'node:events';
import type { IncomingHttpHeaders } from 'node:http';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { WebSocket } from 'ws';
import { WebSocketServer } from 'ws';
import type { Connection } from '../net/connection.ts';
import { MAX_PLAYERS, PAGE_PARAM, PLAYER_PARAM, WINDOW_PARAM } from '../net/protocol.ts';
import type { Game, Monitor } from './game.ts';
import { keepTicking } from './gameClock.ts';

/** Reports carry a picture of the screen, which can take a few megabytes on a large one. */
const MAX_MESSAGE_BYTES = 8 * 1024 * 1024;
/**
 * How often to ask each client whether it is still there, and how many questions in a row may go
 * unanswered, which makes ten seconds at most. Browsers answer by themselves, also for a page in the
 * background that hardly runs. Counted rather than timed, so that nobody is taken for gone because
 * this computer slept.
 */
const HEARTBEAT_MS = 2500;
const MAX_UNANSWERED = 3;
/** Keys and ids are shorter than this. */
const MAX_KEY = 64;

type OnConnect = (connection: Connection, params: URLSearchParams) => void;

type JoinedFrom = NonNullable<Parameters<Game['join']>[2]>;

export interface RunningServer {
    port: number;
    /**
     * Takes connections at a path of its own, such as `/workshop`, which have nothing to do with the
     * game. `params` are those of the address.
     */
    open(path: string, onConnect: OnConnect): void;
    close(): Promise<void>;
}

/**
 * Runs a game in real time and lets players join over WebSockets, from our own pages alone. Port 0 picks a free one. With another
 * clock than the computer's, in milliseconds, the game goes as fast as that one does, or stands still.
 */
export async function serve(
    game: Game,
    host: string,
    port: number,
    monitor?: Monitor,
    heartbeatMs = HEARTBEAT_MS,
    readClock = () => performance.now(),
): Promise<RunningServer> {
    // Clients ask over plain http whether it is there before they connect, see `openWebSocket`.
    const web = createServer((_request, response) => void response.writeHead(204).end());
    const server = new WebSocketServer({ server: web, maxPayload: MAX_MESSAGE_BYTES });
    /** How many questions in a row each client hasn't answered. */
    const unanswered = new WeakMap<WebSocket, number>();
    const heartbeat = setInterval(() => {
        for (const socket of server.clients) {
            const count = unanswered.get(socket) ?? 0;
            // Its close follows at once, without waiting for the other end.
            if (count >= MAX_UNANSWERED) socket.terminate();
            else if (socket.readyState === socket.OPEN) {
                unanswered.set(socket, count + 1);
                socket.ping();
            }
        }
    }, heartbeatMs);
    const doors = new Map<string, OnConnect>();
    server.on('connection', (socket, { url = '/', headers }) => {
        // Not as a whole URL, as anyone can ask for one that is malformed.
        const [path = '/', search] = url.split(/\?(.*)/s);
        const params = new URLSearchParams(search);
        unanswered.set(socket, 0);
        for (const sign of ['pong', 'message']) socket.on(sign, () => unanswered.set(socket, 0));
        // Any website that someone has open can ask this computer for a connection, and would get the terminal.
        if (!isOwnPage(headers)) return socket.terminate();
        const door = doors.get(path);
        if (door) return door(toConnection(socket), params);
        game.join(toConnection(socket), ...readIdentity(params));
    });
    web.listen(port, host);
    await once(web, 'listening');

    // With nobody there, there is nothing to learn, and the log would grow all night.
    const clock = keepTicking(
        game,
        () => (server.clients.size > 0 ? monitor : undefined),
        readClock,
    );

    return {
        port: (web.address() as AddressInfo).port,
        open: (path, onConnect) => void doors.set(path, onConnect),
        async close() {
            clock.stop();
            clearInterval(heartbeat);
            for (const socket of server.clients) socket.terminate();
            server.close();
            web.close();
            web.closeAllConnections();
            await once(web, 'close');
        },
    };
}

/** Who connects, as `identify` in the client says it, for `Game.join`. */
export function readIdentity(params: URLSearchParams): [string | undefined, JoinedFrom] {
    const window = Number(params.get(WINDOW_PARAM));
    const isWindow = Number.isInteger(window) && window >= 1 && window <= MAX_PLAYERS;
    const page = params.get(PAGE_PARAM)?.slice(0, MAX_KEY);
    return [
        params.get(PLAYER_PARAM)?.slice(0, MAX_KEY),
        { ...(isWindow && { window }), ...(page !== undefined && { page }) },
    ];
}

const LOCAL = ['localhost', '127.0.0.1', '[::1]'];

/** Whether a page asks that comes from the same computer as this server, on whichever port. */
export function isOwnPage({ origin, host }: Pick<IncomingHttpHeaders, 'origin' | 'host'>): boolean {
    // Only browsers say where a page is from, and they always do.
    if (origin === undefined) return true;
    try {
        const [from, to] = [new URL(origin).hostname, new URL(`http://${host}`).hostname];
        return from === to || (LOCAL.includes(from) && LOCAL.includes(to));
    } catch {
        return false;
    }
}

function toConnection(socket: WebSocket): Connection {
    // Without a handler, a network error would crash the process. A close always follows.
    socket.on('error', (error) => console.warn('Connection error:', error.message));
    return {
        send: (data) => socket.send(data),
        close: () => socket.close(),
        onMessage: (handler) =>
            socket.on('message', (data) => handler((data as Buffer).toString())),
        onClose: (handler) => socket.on('close', handler),
        onAlive: (handler) => socket.on('pong', handler),
    };
}
