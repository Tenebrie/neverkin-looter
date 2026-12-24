import type { Migration } from './allMigrations.ts';

/**
 * Characters can have `skills`, which says what is in each of their slots. Those from before have what their
 * class lists, as anyone does who never changed it.
 */
export const to6ChosenSkills: Migration = {
    name: 'to6ChosenSkills',
    migrate: (save) => save,
};
