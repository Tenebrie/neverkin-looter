import type { Connection } from '../net/connection.ts';

export function openWebSocket(url: string): Connection {
  const socket = new WebSocket(url);
  return {
    send(data) {
      if (socket.readyState === WebSocket.OPEN) socket.send(data);
    },
    close: () => socket.close(),
    onMessage: (handler) =>
      socket.addEventListener('message', ({ data }) => handler(data as string)),
    onClose: (handler) => socket.addEventListener('close', handler),
  };
}
