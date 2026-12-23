import type { Json, JsonRecord, Migration } from './allMigrations.ts';

/** What each class was called, and the only body it had. The prototype has none to choose. */
const CLASSES = new Map<Json, JsonRecord>([
    ['hexdealer', { name: 'Hexdealer', body: 'human', gender: 'female' }],
    ['briar', { name: 'Briar', body: 'cervitaur', gender: 'female' }],
    ['moire', { name: 'Moiré', body: 'human', gender: 'female' }],
    ['player', { name: 'Prototype' }],
]);

const isRecord = (value: Json | undefined): value is JsonRecord =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Characters have a name, a body and a gender. Older ones get what their class had. Those of a class
 * from another version stay as they are, and count as what that class usually has.
 */
export const to2NameBodyAndGender: Migration = {
    name: 'to2NameBodyAndGender',
    migrate(save) {
        for (const player of Array.isArray(save.players) ? save.players : []) {
            if (!isRecord(player) || !Array.isArray(player.characters)) continue;
            player.characters = player.characters.map((character) => {
                const usual = isRecord(character) && CLASSES.get(character.class ?? null);
                return usual ? { ...usual, ...character } : character;
            });
        }
        return save;
    },
};
