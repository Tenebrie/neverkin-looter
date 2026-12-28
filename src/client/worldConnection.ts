import type { Connection } from '../net/connection.ts';
import type { PlayedWorld } from './playedWorld.ts';

const RECONNECT_MS = 500;

export interface WorldConnection {
    /** The world that we are connected to, or were last. Undefined before the first time. */
    readonly played: PlayedWorld | undefined;
    connect(): void;
    /** Leaves the game, and connects again at once. */
    leave(): void;
}

/** Connects to the server, again and again as needed, with a new `PlayedWorld` each time. */
export function createWorldConnection({
    open,
    enter,
    onConnected,
    onLeaving,
    onReconnecting,
    onRestarted,
}: {
    open: () => Connection;
    /** Everything about the world behind a connection, with nothing in it yet. */
    enter: (connection: Connection) => PlayedWorld;
    onConnected: (played: PlayedWorld) => void;
    /** Hears of the player leaving, before they are in another world. */
    onLeaving: () => void;
    /** The same after losing a connection. */
    onReconnecting: () => void;
    /** Hears that the server comes back as another build. */
    onRestarted: () => void;
}): WorldConnection {
    let played: PlayedWorld | undefined;
    let leave = () => {};
    const connect = () => {
        const connection = open();
        const opened = enter(connection);
        played = opened;
        onConnected(opened);
        let hasLeft = false;
        leave = () => {
            hasLeft = true;
            connection.close();
            onLeaving();
            connect();
        };
        connection.onClose(() => {
            opened.walkToGoal.cancel();
            if (hasLeft) return;
            const { isRestarting, isReplaced } = opened.session;
            if (isRestarting) onRestarted();
            // Coming back by itself would throw the other tab out, which would do the same. The menu asks.
            else if (!isReplaced)
                setTimeout(() => {
                    // Whoever left meanwhile is connected again already.
                    if (hasLeft) return;
                    onReconnecting();
                    connect();
                }, RECONNECT_MS);
        });
    };
    return {
        get played() {
            return played;
        },
        connect,
        leave: () => leave(),
    };
}
