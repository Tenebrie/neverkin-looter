import { DEFAULT_PORT } from '../net/protocol.ts';
import type { WorkshopAnswers, WorkshopRequest } from '../net/workshopChanges.ts';
import { WORKSHOP_PATH } from '../net/workshopChanges.ts';

/** How long the server may take for an answer. */
const PATIENCE_MS = 10_000;

/** Asks the game's server, and rejects if it can't be reached. `Answers` are by what is asked. */
export type AskServer<Request extends { type: string; id: number }, Answers> = <
    Type extends keyof Answers,
>(
    request: Omit<Extract<Request, { type: Type }>, 'id'> & { type: Type },
) => Promise<Answers[Type]>;

export type Ask = AskServer<WorkshopRequest, WorkshopAnswers>;

/**
 * The way of a page that is a tool to the game's server, at a path of its own. It is only connected while something is asked, as the server may
 * restart at any time while someone works on the game.
 */
export function createPageConnection<Request extends { type: string; id: number }, Answers>(
    path: string,
): AskServer<Request, Answers> {
    const server = window.gameConfig?.server ?? `ws://${window.location.hostname}:${DEFAULT_PORT}`;
    let lastId = 0;
    return (request) =>
        new Promise((resolve, reject) => {
            const id = ++lastId;
            const socket = new WebSocket(`${server}${path}`);
            const end = (finish: () => void) => {
                clearTimeout(timer);
                finish();
                socket.close();
            };
            const fail = () => end(() => reject(new Error('The game’s server can’t be reached')));
            const timer = setTimeout(fail, PATIENCE_MS);
            socket.addEventListener('open', () => socket.send(JSON.stringify({ ...request, id })));
            socket.addEventListener('message', ({ data }: MessageEvent<string>) => {
                const answer = JSON.parse(data) as { id: number };
                if (answer.id === id) end(() => resolve(answer as never));
            });
            socket.addEventListener('close', fail);
        });
}

export const createWorkshopConnection = (): Ask =>
    createPageConnection<WorkshopRequest, WorkshopAnswers>(WORKSHOP_PATH);
