import { PLAYER_PARAM, WINDOW_PARAM } from '../net/protocol.ts';

const STORED_AS = 'entailorment-player';
const WINDOW_STORED_AS = 'entailorment-window';

/**
 * Adds who we are to the server's address, so that we go on with the same character. The key belongs
 * to the browser, and lasts when all its windows are closed. Each window that is open at the same
 * time is a player of its own, and the server numbers them.
 */
export function identify(server: string): string {
    let key = localStorage.getItem(STORED_AS);
    if (key === null) {
        // Not `randomUUID`, which browsers only offer on localhost and HTTPS.
        key = [...crypto.getRandomValues(new Uint32Array(4))].map((n) => n.toString(36)).join('-');
        localStorage.setItem(STORED_AS, key);
    }
    const url = new URL(server);
    url.searchParams.set(PLAYER_PARAM, key);
    // So that windows that all come back at once, after a restart, don't swap characters.
    const window = sessionStorage.getItem(WINDOW_STORED_AS);
    if (window !== null) url.searchParams.set(WINDOW_PARAM, window);
    return url.href;
}

let isRemembered = false;

/**
 * Remembers which window the server took this one for, the first time since the page was loaded.
 * After a lost connection it may be another for a while, until the server notices that the old one is
 * gone.
 */
export function rememberWindow(number: number): void {
    if (isRemembered) return;
    isRemembered = true;
    // It is copied when a window is duplicated, and the server then gives the copy another.
    sessionStorage.setItem(WINDOW_STORED_AS, `${number}`);
}
