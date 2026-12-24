import type { Json, JsonRecord, Migration } from './allMigrations.ts';

/** Kinds of item that are gone, and what they became. */
const BECAME: ReadonlyMap<Json | undefined, string> = new Map([
    ['hatchet', 'harbourCutlass'],
    ['paringKnife', 'fencingFoil'],
]);

/** Renames the kinds wherever an item is: worn, in a bag or locker, on the ground or on a shopkeeper. */
function rename(value: Json): Json {
    if (Array.isArray(value)) return value.map(rename);
    if (typeof value !== 'object' || value === null) return value;
    const renamed = Object.entries(value).map(([key, its]): [string, Json] => [
        key,
        key === 'kind' ? (BECAME.get(its) ?? its) : rename(its),
    ]);
    return Object.fromEntries(renamed);
}

/** Axes and knives are gone: a hatchet becomes a cutlass and a paring knife a foil, with their affixes. */
export const to4SwordsAndRapiers: Migration = {
    name: 'to4SwordsAndRapiers',
    migrate(save): JsonRecord {
        const { world, players } = save;
        return {
            ...save,
            ...(world !== undefined && { world: rename(world) }),
            ...(players !== undefined && { players: rename(players) }),
        };
    },
};
