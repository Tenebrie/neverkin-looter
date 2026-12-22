/** Text, or bytes for what must be small. */
export type Message = string | Uint8Array<ArrayBuffer>;

/** A two-way, ordered message channel. Hides whether it is a WebSocket, WebRTC or a test. */
export interface Connection {
    send(data: Message): void;
    close(): void;
    onMessage(handler: (data: Message) => void): void;
    onClose(handler: () => void): void;
    /** Hears of every sign that the other end is still there, for those that can tell. */
    onAlive?(handler: () => void): void;
}

/** How much longer than usual a message may take. */
const MAX_UNEVENNESS = 1.2;

/** Delays messages both ways, unevenly but in order, to play as if over the internet. */
export function addLag(connection: Connection, roundTripMs: number): Connection {
    if (roundTripMs <= 0) return connection;
    const sendLater = createDelay(roundTripMs / 2, (data) => connection.send(data));
    return {
        send: sendLater,
        close: () => connection.close(),
        onMessage: (handler) => connection.onMessage(createDelay(roundTripMs / 2, handler)),
        // Not before what was sent earlier, such as why it closes.
        onClose: (handler) =>
            connection.onClose(() => setTimeout(handler, (roundTripMs / 2) * MAX_UNEVENNESS)),
    };
}

function createDelay(ms: number, deliver: (data: Message) => void): (data: Message) => void {
    const queue: Message[] = [];
    let lastArrival = 0;
    return (data) => {
        const now = performance.now();
        lastArrival = Math.max(lastArrival, now + ms * (MAX_UNEVENNESS - Math.random() * 0.4));
        queue.push(data);
        // Timers may fire slightly out of order, so each one delivers whatever is next in line.
        setTimeout(() => {
            const next = queue.shift();
            if (next !== undefined) deliver(next);
        }, lastArrival - now);
    };
}
