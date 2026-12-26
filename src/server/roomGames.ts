import type { Connection } from '../net/connection.ts';
import { parseRoomControl, ROOM_GAME_PARAM } from '../net/roomChanges.ts';
import type { Content } from '../sim/content.ts';
import type { Monitor } from './game.ts';
import type { GenerateRoom, RoomGame } from './roomGame.ts';
import { createRoomGame } from './roomGame.ts';

/** More pages than anyone has open. Each costs as much as a game. */
const MAX_GAMES = 8;

/**
 * The games of all pages of the rift workshop. A page `control`s its own, which lasts as long as that connection, and the
 * frame in the page `play`s it. Both give the same id, and either may come first after the server was away.
 */
export function createRoomGames(content: Content, generate: GenerateRoom, monitor?: Monitor) {
    const games = new Map<string, RoomGame>();
    return {
        control(connection: Connection, params: URLSearchParams): void {
            const id = params.get(ROOM_GAME_PARAM);
            if (id === null) return connection.close();
            let own: RoomGame | undefined;
            let isClosed = false;
            connection.onMessage((data) => {
                if (isClosed) return;
                const asked = parseRoomControl(data);
                const isKnown =
                    asked?.type !== 'show' ||
                    (Object.hasOwn(content.tilesets ?? {}, asked.shown.place) &&
                        Object.hasOwn(content.classes ?? {}, asked.shown.class));
                // Nothing of ours sends anything else.
                if (!asked || !isKnown) return connection.close();
                if (own) return own.control(asked);
                if (asked.type !== 'show') return;
                const last = games.get(id);
                if (!last && games.size >= MAX_GAMES) return connection.close();
                last?.stop();
                own = createRoomGame(content, generate, asked.shown, {
                    ...(monitor && { monitor }),
                    onState: (state) => connection.send(JSON.stringify(state)),
                });
                games.set(id, own);
            });
            connection.onClose(() => {
                isClosed = true;
                if (!own) return;
                own.stop();
                if (games.get(id) === own) games.delete(id);
            });
        },
        play(connection: Connection, params: URLSearchParams): void {
            const game = games.get(params.get(ROOM_GAME_PARAM) ?? '');
            // Without one, it asks again soon.
            if (game) game.join(connection, params);
            else connection.close();
        },
        /** The game of a page, for tests. */
        get: (id: string): RoomGame | undefined => games.get(id),
        listIds: (): string[] => [...games.keys()],
    };
}

export type RoomGames = ReturnType<typeof createRoomGames>;
