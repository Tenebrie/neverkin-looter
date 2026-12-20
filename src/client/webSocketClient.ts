import type { Connection } from '../net/connection.ts';

export function openWebSocket(url: string): Connection {
    const socket = new WebSocket(url);
    socket.binaryType = 'arraybuffer';
    return {
        send(data) {
            if (socket.readyState === WebSocket.OPEN) socket.send(data);
        },
        close: () => socket.close(),
        onMessage: (handler) =>
            socket.addEventListener('message', ({ data }: MessageEvent<string | ArrayBuffer>) =>
                handler(typeof data === 'string' ? data : new Uint8Array(data)),
            ),
        onClose: (handler) => socket.addEventListener('close', handler),
    };
}
