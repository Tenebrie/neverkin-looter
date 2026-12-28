import type { Migration } from './allMigrations.ts';

/**
 * Characters have a `lootQueue`, with what is going to drop for them soon. Those from before have none, as it is for
 * new players, and one that is missing is read as empty.
 */
export const to10LootQueue: Migration = {
    name: 'to10LootQueue',
    migrate: (save) => save,
};
