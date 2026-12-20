import { PLAYER_PARAM } from '../net/protocol.ts';

const STORED_AS = 'entailorment-player';

/** Adds who we are to the server's address, so that a refresh continues the same game. */
export function identify(server: string): string {
    // Each tab has its own, so two tabs are two players.
    let key = sessionStorage.getItem(STORED_AS);
    if (key === null) {
        // Not `randomUUID`, which browsers only offer on localhost and HTTPS.
        key = [...crypto.getRandomValues(new Uint32Array(4))].map((n) => n.toString(36)).join('-');
        sessionStorage.setItem(STORED_AS, key);
    }
    const url = new URL(server);
    url.searchParams.set(PLAYER_PARAM, key);
    return url.href;
}
