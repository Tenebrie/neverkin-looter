import { DEFAULT_PORT } from '../net/protocol.ts';

/** Where the game's server is, unless the page was told otherwise before it started. */
export const getServerAddress = (): string =>
    window.gameConfig?.server ?? `ws://${window.location.hostname}:${DEFAULT_PORT}`;
