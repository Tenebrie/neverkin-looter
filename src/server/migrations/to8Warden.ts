import type { Json, JsonRecord, Migration } from './allMigrations.ts';

const isRecord = (value: Json | undefined): value is JsonRecord =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** The class that was called Sentinel is the Warden. Characters keep the names that players gave them. */
export const to8Warden: Migration = {
    name: 'to8Warden',
    migrate(save) {
        for (const player of Array.isArray(save.players) ? save.players : []) {
            if (!isRecord(player) || !Array.isArray(player.characters)) continue;
            for (const character of player.characters)
                if (isRecord(character) && character.class === 'sentinel')
                    character.class = 'warden';
        }
        return save;
    },
};
