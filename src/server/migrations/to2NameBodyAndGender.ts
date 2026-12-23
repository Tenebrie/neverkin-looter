import type { Json, JsonRecord, Migration } from './allMigrations.ts';

/**
 * What each class is by now, with its usual body. Two were known by the names of people until then.
 * The prototype has no body to choose.
 */
const CLASSES = new Map<Json, JsonRecord>([
    ['hexdealer', { name: 'Hexdealer', class: 'hexdealer', body: 'human', gender: 'female' }],
    ['briar', { name: 'Sentinel', class: 'sentinel', body: 'cervitaur', gender: 'female' }],
    ['moire', { name: 'Dancer', class: 'dancer', body: 'human', gender: 'female' }],
    ['player', { name: 'Prototype', class: 'player' }],
]);

const isRecord = (value: Json | undefined): value is JsonRecord =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Characters have a name, a body and a gender, and two classes have another id. Older characters are
 * called by their class, and get what it had. Those of a class from another version stay as they are,
 * and count as what that class usually has.
 */
export const to2NameBodyAndGender: Migration = {
    name: 'to2NameBodyAndGender',
    migrate(save) {
        for (const player of Array.isArray(save.players) ? save.players : []) {
            if (!isRecord(player) || !Array.isArray(player.characters)) continue;
            player.characters = player.characters.map((character) => {
                if (!isRecord(character)) return character;
                const { class: kind = null, ...rest } = character;
                const usual = CLASSES.get(kind);
                return usual ? { ...usual, ...rest } : character;
            });
        }
        return save;
    },
};
