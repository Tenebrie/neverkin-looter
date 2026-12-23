import type { Json, JsonRecord, Migration } from './allMigrations.ts';

/** Until now, the second window of a browser had `.2` after the browser's key, and so on up to 4. */
const WINDOW = /^(.+)\.([2-4])$/s;

type Player = JsonRecord & { key: string; characters: Json[] };

const isRecord = (value: Json | undefined): value is JsonRecord =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
const isPlayer = (value: Json): value is Player =>
    isRecord(value) && typeof value.key === 'string' && Array.isArray(value.characters);

/** Gives an id to those without one, which no other character of the same player has. */
function identify(characters: readonly Json[]): Json[] {
    const taken = new Set(characters.map((one) => (isRecord(one) ? one.id : undefined)));
    let count = 0;
    return characters.map((character) => {
        if (!isRecord(character) || character.id !== undefined) return character;
        do count++;
        while (taken.has(`old${count}`));
        return { id: `old${count}`, ...character };
    });
}

/**
 * All characters of a browser are in one list, from which players choose, and each has an id. Until now
 * each window had a list of its own, of which it played the first. Those of the first window come
 * first.
 */
export const to3CharacterList: Migration = {
    name: 'to3CharacterList',
    migrate(save) {
        const { players, leftOver = [] } = save;
        if (!Array.isArray(players)) return save;
        const merged: Json[] = [];
        const lost: Json[] = [];
        /** By the key of the browser: its entry, and the characters of each of its windows. */
        const browsers = new Map<string, { entry: JsonRecord; windows: Json[][] }>();
        /** Of several with the same key, the game only reads the first. */
        const seen = new Set<string>();
        for (const player of players) {
            if (!isPlayer(player) || seen.has(player.key)) {
                merged.push(player);
                continue;
            }
            const { key, characters, ...rest } = player;
            seen.add(key);
            const [, browser = key, number = '1'] = WINDOW.exec(key) ?? [];
            const known = browsers.get(browser);
            const { entry, windows } = known ?? { entry: { key: browser }, windows: [] };
            if (!known) {
                browsers.set(browser, { entry, windows });
                merged.push(entry);
            }
            windows[Number(number)] = characters;
            // Whatever else is known about a window has no place in the browser's own entry.
            if (key === browser) Object.assign(entry, rest);
            else if (Object.keys(rest).length > 0) lost.push({ key, ...rest });
        }
        for (const { entry, windows } of browsers.values())
            entry.characters = identify(windows.flat());
        return {
            ...save,
            players: merged,
            ...(lost.length > 0 && { leftOver: [...[leftOver].flat(), ...lost] }),
        };
    },
};
