import type { Migration } from './allMigrations.ts';

/** Items can have a `count`, which says how many lie on top of each other. Those from before are one each. */
export const to7StackedItems: Migration = {
    name: 'to7StackedItems',
    migrate: (save) => save,
};
