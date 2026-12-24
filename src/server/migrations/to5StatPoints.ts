import type { Json, JsonRecord, Migration } from './allMigrations.ts';

/** What a level multiplied amounts by when this was written: twice as much every ten levels. */
const getFactor = (level: Json | undefined): number =>
    typeof level === 'number' && level > 1 ? 2 ** ((level - 1) / 10) : 1;

/** Affixes whose percentage became as many points, which grow with the item's level. */
const TO_POINTS: ReadonlySet<Json | undefined> = new Set([
    'poised',
    'flourishing',
    'keenEyed',
    'cruel',
]);

/** Affixes whose value was about something else, and what they roll at level 1 instead. All rolled the same. */
const NOW_ROLL: ReadonlyMap<Json | undefined, number> = new Map([
    // It was a percentage more damage, and is flat damage.
    ['bracing', 10],
    // It was a percentage more damage, and is haste.
    ['ofNerve', 10],
    // It was movement speed, which is the same for all, and is haste.
    ['purposeful', 10],
]);

const isRecord = (value: Json | undefined): value is JsonRecord =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

function convertAffix(affix: Json, level: Json | undefined): Json {
    if (!isRecord(affix) || typeof affix.value !== 'number') return affix;
    const base = NOW_ROLL.get(affix.id) ?? (TO_POINTS.has(affix.id) ? affix.value : undefined);
    return base === undefined
        ? affix
        : { ...affix, value: Math.max(1, Math.round(base * getFactor(level))) };
}

/** Converts the affixes of items wherever those are: worn, in a bag or locker, or on the ground. */
function convert(value: Json): Json {
    if (Array.isArray(value)) return value.map(convert);
    if (!isRecord(value)) return value;
    const { affixes, level } = value;
    const converted = Object.entries(value).map(([key, its]): [string, Json] => [
        key,
        key === 'affixes' && Array.isArray(affixes)
            ? affixes.map((affix) => convertAffix(affix, level))
            : convert(its),
    ]);
    return Object.fromEntries(converted);
}

/**
 * Precision, ferocity and haste are counted in points instead of percent, and grow with the item's level.
 * Items keep what they gave to someone of their level.
 */
export const to5StatPoints: Migration = {
    name: 'to5StatPoints',
    migrate(save): JsonRecord {
        const { world, players } = save;
        return {
            ...save,
            ...(world !== undefined && { world: convert(world) }),
            ...(players !== undefined && { players: convert(players) }),
        };
    },
};
