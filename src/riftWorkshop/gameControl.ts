import { openWebSocket } from '../client/webSocketClient.ts';
import { getServerAddress } from '../client/serverAddress.ts';
import type { RoomControl, RoomGameState, ShownRoom } from '../net/roomChanges.ts';
import { ROOM_CONTROL_PATH, ROOM_GAME_PARAM } from '../net/roomChanges.ts';

const RECONNECT_MS = 500;
/** How often the game follows a drawing that goes on changing. */
const FOLLOW_MS = 150;

/**
 * The way of the page to its own game on the server, which lasts as long as this connection. After the server was
 * away, it makes the same game again.
 */
export function createGameControl(id: string, onState: (state: RoomGameState) => void) {
    let shown: ShownRoom | undefined;
    let connection: ReturnType<typeof openWebSocket> | undefined;
    let isOpen = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sentAt = -Infinity;

    const send = (control: RoomControl) => {
        if (isOpen) connection?.send(JSON.stringify(control));
    };
    const showNow = () => {
        clearTimeout(timer);
        timer = undefined;
        sentAt = performance.now();
        if (shown) send({ type: 'show', shown });
    };
    const connect = () => {
        connection = openWebSocket(
            `${getServerAddress()}${ROOM_CONTROL_PATH}?${ROOM_GAME_PARAM}=${encodeURIComponent(id)}`,
        );
        connection.onOpen(() => {
            isOpen = true;
            showNow();
        });
        connection.onMessage((data) => onState(JSON.parse(data as string) as RoomGameState));
        connection.onClose(() => {
            isOpen = false;
            onState({ areAwake: false, character: null });
            setTimeout(connect, RECONNECT_MS);
        });
    };
    connect();

    return {
        /** Shows this room from now on: at once, or soon for one that is still being drawn. */
        show(next: ShownRoom, isDrawing: boolean): void {
            if (JSON.stringify(next) === JSON.stringify(shown)) {
                // What was put off is what there is now.
                if (!isDrawing && timer !== undefined) showNow();
                return;
            }
            shown = next;
            if (!isDrawing) return showNow();
            timer ??= setTimeout(showNow, Math.max(0, sentAt + FOLLOW_MS - performance.now()));
        },
        tell: (control: Exclude<RoomControl, { type: 'show' }>): void => {
            // What it is about comes first.
            if (timer !== undefined) showNow();
            send(control);
        },
    };
}
