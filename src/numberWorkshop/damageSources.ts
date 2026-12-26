// Where damage comes from, so that one can see which type of damage is behind it.

export const DAMAGE_GROUPS = {
    physical: 'Physical',
    kinetic: 'Kinetic',
    fire: 'Fire',
    cold: 'Cold',
    static: 'Static',
    nature: 'Nature',
    force: 'Force',
    spirit: 'Spirit',
    withering: 'Withering',
    other: 'Other',
} as const;
export type DamageGroup = keyof typeof DAMAGE_GROUPS;
export const DAMAGE_GROUP_NAMES = Object.keys(DAMAGE_GROUPS) as DamageGroup[];

/** Hits by the name of their type, and what takes health without hitting by the name of its buff. */
export const DAMAGE_SOURCES = {
    physical: { group: 'physical', name: 'Hits' },
    wounded: { group: 'physical', name: 'Bleeding' },
    kinetic: { group: 'kinetic', name: 'Hits' },
    fire: { group: 'fire', name: 'Hits' },
    burning: { group: 'fire', name: 'Burning' },
    cold: { group: 'cold', name: 'Hits' },
    static: { group: 'static', name: 'Hits' },
    lightning: { group: 'static', name: 'Lightning' },
    nature: { group: 'nature', name: 'Hits' },
    poisoned: { group: 'nature', name: 'Poison' },
    force: { group: 'force', name: 'Hits' },
    spirit: { group: 'spirit', name: 'Hits' },
    withered: { group: 'withering', name: 'Withered' },
    /** What stitches share, and what items deal without leaving any effects. */
    other: { group: 'other', name: 'Stitches and items' },
} as const satisfies Record<string, { group: DamageGroup; name: string }>;
export type DamageSource = keyof typeof DAMAGE_SOURCES;
export const DAMAGE_SOURCE_NAMES = Object.keys(DAMAGE_SOURCES) as DamageSource[];

/** Damage per second by where it came from. What is missing dealt nothing. */
export type DamageBySource = Readonly<Partial<Record<DamageSource, number>>>;

export const sumSources = (damage: DamageBySource, group?: DamageGroup): number =>
    DAMAGE_SOURCE_NAMES.reduce(
        (sum, source) =>
            group === undefined || DAMAGE_SOURCES[source].group === group
                ? sum + (damage[source] ?? 0)
                : sum,
        0,
    );

/** The mean of what several dealt. */
export function averageSources(all: readonly DamageBySource[]): DamageBySource {
    return Object.fromEntries(
        DAMAGE_SOURCE_NAMES.flatMap((source) => {
            const sum = all.reduce((total, damage) => total + (damage[source] ?? 0), 0);
            return sum > 0 ? [[source, sum / all.length] as const] : [];
        }),
    );
}
