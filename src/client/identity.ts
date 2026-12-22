import { PAGE_PARAM, PLAYER_PARAM, WINDOW_PARAM } from '../net/protocol.ts';

const STORED_AS = 'entailorment-player';
const WINDOW_STORED_AS = 'entailorment-window';
/** The id of the page that this tab showed last, only while it shows none. */
const LAST_PAGE_STORED_AS = 'entailorment-last-page';

/** Not `randomUUID`, which browsers only offer on localhost and HTTPS. */
const createKey = () =>
    [...crypto.getRandomValues(new Uint32Array(4))].map((n) => n.toString(36)).join('-');

let page: string | undefined;

/**
 * The id of this page, kept in memory. It goes on after a refresh, but a duplicated tab gets one of
 * its own: what is stored is copied with it, and nothing is stored while the page is there.
 */
function getPage(): string {
    if (page !== undefined) return page;
    const id = sessionStorage.getItem(LAST_PAGE_STORED_AS) ?? createKey();
    page = id;
    sessionStorage.removeItem(LAST_PAGE_STORED_AS);
    window.addEventListener('pagehide', () => sessionStorage.setItem(LAST_PAGE_STORED_AS, id));
    // Back from the browser's cache.
    window.addEventListener('pageshow', () => sessionStorage.removeItem(LAST_PAGE_STORED_AS));
    return id;
}

/**
 * Adds who we are to the server's address, so that we go on with the same character. The key belongs
 * to the browser, and lasts when all its windows are closed. Each window that is open at the same
 * time is a player of its own, and the server numbers them. The page's id lets a new connection take
 * the place of one that was lost before the server noticed.
 */
export function identify(server: string): string {
    let key = localStorage.getItem(STORED_AS);
    if (key === null) {
        key = createKey();
        localStorage.setItem(STORED_AS, key);
    }
    const url = new URL(server);
    url.searchParams.set(PLAYER_PARAM, key);
    url.searchParams.set(PAGE_PARAM, getPage());
    // So that windows that all come back at once, after a restart, don't swap characters.
    const number = sessionStorage.getItem(WINDOW_STORED_AS);
    if (number !== null) url.searchParams.set(WINDOW_PARAM, number);
    return url.href;
}

let remembered: number | undefined;

/** Remembers which window the server takes this one for. Cheap to call every frame. */
export function rememberWindow(number: number): void {
    if (number === remembered) return;
    remembered = number;
    sessionStorage.setItem(WINDOW_STORED_AS, `${number}`);
}
