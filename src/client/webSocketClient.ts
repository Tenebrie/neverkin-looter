import type { Connection } from '../net/connection.ts';

const ASK_AGAIN_MS = 500;

/**
 * Connects as soon as the server answers. It is asked over plain http until then, as Firefox holds back each
 * WebSocket that follows a failed one for longer than the last, up to a minute. The game then stayed
 * away long after its server had come back.
 */
export function openWebSocket(url: string, askAgainMs = ASK_AGAIN_MS): Connection {
    let socket: WebSocket | undefined;
    let isClosed = false;
    const messageHandlers: Parameters<Connection['onMessage']>[0][] = [];
    const closeHandlers: (() => void)[] = [];

    const open = () => {
        socket = new WebSocket(url);
        socket.binaryType = 'arraybuffer';
        socket.addEventListener('message', ({ data }: MessageEvent<string | ArrayBuffer>) => {
            const message = typeof data === 'string' ? data : new Uint8Array(data);
            for (const handle of messageHandlers) handle(message);
        });
        socket.addEventListener('close', () => {
            for (const handle of closeHandlers) handle();
        });
    };
    const ask = async () => {
        const address = url.replace(/^ws/, 'http').replace(/\?.*/, '');
        while (!isClosed) {
            try {
                // Any answer will do, even one from another port, which we may not read.
                await fetch(address, { mode: 'no-cors', cache: 'no-store' });
                break;
            } catch {
                await new Promise((resolve) => setTimeout(resolve, askAgainMs));
            }
        }
        if (!isClosed) open();
    };
    void ask();

    return {
        send(data) {
            if (socket?.readyState === WebSocket.OPEN) socket.send(data);
        },
        close() {
            isClosed = true;
            socket?.close();
        },
        onMessage: (handler) => void messageHandlers.push(handler),
        onClose: (handler) => void closeHandlers.push(handler),
    };
}
