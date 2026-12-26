// Where a player's attention went, which only their client knows: what they were doing, which items they read
// about, and which lay in sight. For the analytics of those who turn them on, see `analyticsLog.ts`.

export const ACTIVITIES = [
    ...(['fight', 'walk', 'stand'] as const),
    /** Standing without touching anything for a while. */
    'idle',
    ...(['inventory', 'shop', 'locker', 'collection', 'skills', 'talk', 'cards', 'menu'] as const),
    /** In another window. */
    'away',
] as const;
export type Activity = (typeof ACTIVITIES)[number];

/** How many seconds went to each thing since the last time. */
export interface Attention {
    readonly activities: Readonly<Partial<Record<Activity, number>>>;
    /** Items whose tooltip was open, by id. */
    readonly read: Readonly<Record<number, number>>;
    /** Items on the ground whose names were in sight, by id. */
    readonly seen: Readonly<Record<number, number>>;
}

/** More than anyone could have in sight. */
const MOST_ITEMS = 1000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const areSeconds = (value: unknown, isKey: (key: string) => boolean): boolean => {
    if (!isRecord(value)) return false;
    const entries = Object.entries(value);
    return (
        entries.length <= MOST_ITEMS &&
        entries.every(([key, seconds]) => isKey(key) && Number.isFinite(seconds))
    );
};
const isId = (key: string) => /^\d{1,15}$/.test(key);
const isActivity = (key: string) => ACTIVITIES.some((one) => one === key);

/** Undefined for anything malformed. */
export function toAttention({
    activities,
    read,
    seen,
}: Record<string, unknown>): Attention | undefined {
    const isRight =
        areSeconds(activities, isActivity) && areSeconds(read, isId) && areSeconds(seen, isId);
    return isRight ? ({ activities, read, seen } as Attention) : undefined;
}
