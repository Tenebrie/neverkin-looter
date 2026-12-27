import type { Json, JsonRecord, Migration } from './allMigrations.ts';

const isRecord = (value: Json | undefined): value is JsonRecord =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** What "of the Sidestep" always was: a percentage more damage. As points, no item could have that many by then. */
const OLD_SIDESTEP = 25;
/** What it rolls at level 1 as points, on average. It grows to twice as much every ten levels. */
const SIDESTEP = 7.5;

function convertAffix(affix: Json, level: Json | undefined): Json {
    if (!isRecord(affix)) return affix;
    // The same share of the damage, under another name.
    if (affix.id === 'ofTheLeech') return { ...affix, id: 'vampiric' };
    if (affix.id !== 'ofTheSidestep' || affix.value !== OLD_SIDESTEP) return affix;
    const growth = typeof level === 'number' && level > 1 ? 2 ** ((level - 1) / 10) : 1;
    return { ...affix, value: Math.round(SIDESTEP * growth) };
}

/** Converts the affixes of items wherever those are: worn, in a bag or locker, or on the ground. */
function convert(value: Json): Json {
    if (Array.isArray(value)) return value.map(convert);
    if (!isRecord(value)) return value;
    const { level } = value;
    return Object.fromEntries(
        Object.entries(value).map(([key, its]): [string, Json] => [
            key,
            key === 'affixes' && Array.isArray(its)
                ? its.map((affix) => convertAffix(affix, level))
                : convert(its),
        ]),
    );
}

/** "Of the Leech" became Vampiric, and "of the Sidestep" gives points instead of a percentage. */
export const to9Vampirism: Migration = {
    name: 'to9Vampirism',
    migrate(save): JsonRecord {
        const { world, players } = save;
        return {
            ...save,
            ...(world !== undefined && { world: convert(world) }),
            ...(players !== undefined && { players: convert(players) }),
        };
    },
};
