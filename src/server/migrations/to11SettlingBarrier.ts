import type { Json, JsonRecord, Migration } from './allMigrations.ts';

const isRecord = (value: Json | undefined): value is JsonRecord =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** From this item level on, both of the others have a second tier. */
const SECOND_TIER = 6;
/** What Humming rolls now, compared with before: a barrier that is always coming back is worth more. */
const HUMMING = 3 / 9.5;

/** What an affix is now. One in a list of what is going to drop has no value yet. */
function convertAffix(affix: Json, level: Json | undefined): Json {
    if (!isRecord(affix)) return affix;
    const hasTwo = typeof level === 'number' && level >= SECOND_TIER;
    const give = (id: string, value: number) => ({
        ...affix,
        id,
        ...('value' in affix && { value }),
    });
    if (affix.id === 'quickcharge') return give('sealed', hasTwo ? 30 : 23);
    if (affix.id === 'retorting') return give('retorting', hasTwo ? 28 : 23);
    if (affix.id === 'humming' && typeof affix.value === 'number')
        return give('humming', Math.max(1, Math.round(affix.value * HUMMING)));
    return affix;
}

/** Converts the affixes of items wherever those are: worn, in a bag or locker, on the ground or still to drop. */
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

/**
 * Barriers settle where they fade as fast as they are generated. Quickcharge, which had them refill sooner, became
 * Sealed, Retorting gives a share instead of an amount, and Humming gives less.
 */
export const to11SettlingBarrier: Migration = {
    name: 'to11SettlingBarrier',
    migrate(save): JsonRecord {
        const { world, players } = save;
        return {
            ...save,
            ...(world !== undefined && { world: convert(world) }),
            ...(players !== undefined && { players: convert(players) }),
        };
    },
};
