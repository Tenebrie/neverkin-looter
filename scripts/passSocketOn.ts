import type { IncomingMessage } from 'node:http';
import { connect } from 'node:net';
import type { Duplex } from 'node:stream';

/** Hands a WebSocket on to another server on this computer, byte for byte. */
export function passSocketOn(
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
    { host, port, path }: { host: string; port: number; path: string | undefined },
): void {
    const server = connect(port, host);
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
        server.write(`GET ${path} HTTP/1.1\r\n${headers.join('\r\n')}\r\n\r\n`);
        server.write(head);
        server.pipe(socket).pipe(server);
    });
}
