import type { Content } from '../sim/content.ts';
import type { Session } from './session.ts';
import type { GameSound } from './sound/gameSound.ts';
import type { Terminal } from './terminal/terminal.ts';

declare global {
    interface Window {
        /**
         * Set before the game starts to choose another server or amount of simulated lag. `camera`
         * may be set at any time, for pictures: where the camera is, as seen from whoever it
         * follows, and the height it looks at above them. With `at`, a place in the world instead.
         */
        gameConfig?: {
            server?: string;
            lag?: number;
            camera?: { from: [number, number, number]; height: number; at?: [number, number] };
        };
        /**
         * Lets tests and the console inspect the running game, and run lines in its terminal.
         * Development only.
         */
        game?: Pick<Session, 'world' | 'playerId' | 'paused'> &
            Pick<Terminal, 'run'> & {
                sound: Pick<GameSound, 'counts' | 'listHeard' | 'play' | 'vote'>;
                /** What the client goes by, for tests that change something about it. */
                content: Content;
            };
    }
}

/** Puts what is played now on the window. */
export function exposeGame(
    session: Session,
    tools: Pick<NonNullable<Window['game']>, 'run' | 'sound' | 'content'>,
): void {
    window.game = Object.assign(session, tools);
}
