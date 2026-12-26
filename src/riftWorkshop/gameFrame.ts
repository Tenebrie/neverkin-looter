import { getServerAddress } from '../client/serverAddress.ts';
import { ROOM_GAME_PARAM, ROOM_GAME_PATH } from '../net/roomChanges.ts';
import { handPageKeysToPage } from './gameKeys.ts';

// The page in the frame of the rift workshop: the game itself, which only joins another world than usual.

/**
 * The tab's storage is that of the page around it, and of the game that opened that: its terminal, its character, and what
 * is being written in reports. The game here has nothing to do with those, so it remembers its own, while it is open.
 */
function createOwnStorage(): Storage {
    const kept = new Map<string, string>();
    return {
        get length() {
            return kept.size;
        },
        key: (index) => [...kept.keys()][index] ?? null,
        getItem: (key) => kept.get(key) ?? null,
        setItem: (key, value) => void kept.set(key, value),
        removeItem: (key) => void kept.delete(key),
        clear: () => kept.clear(),
    };
}
Object.defineProperty(window, 'sessionStorage', { value: createOwnStorage() });

const room = new URLSearchParams(location.search).get(ROOM_GAME_PARAM) ?? '';
window.gameConfig = {
    ...window.gameConfig,
    server: `${getServerAddress()}${ROOM_GAME_PATH}?${ROOM_GAME_PARAM}=${encodeURIComponent(room)}`,
};
// There is no town to go to, and the frame is too narrow for its hint.
const style = document.createElement('style');
style.textContent = '#hint { display: none; }';
document.head.append(style);
handPageKeysToPage();
// Only now, as it connects at once.
await import('../client/main.ts');
