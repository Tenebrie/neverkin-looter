/**
 * How heavy something is, which says how much it leaves behind: 1 for a heavy attack, much less for a light one, and more
 * for a boss. If everything left deep marks, none would mean anything. Many at once share it, see `Start.share`.
 */
export const WEIGHTS = {
    /** A hit, and one that should be seen more clearly. */
    hit: 0.22,
    blow: 0.4,
    /** Something in the air on its way, and the same once it is charged. */
    flying: 0.42,
    charged: 1,
} as const;

/** The radius of what a heavy attack hits, more or less, in metres. */
const USUAL = 2.1;
/** The most that anything weighs. */
const MOST = 1.6;

/** How heavy something is that hits all of a circle: the smaller, the lighter, and only those of bosses get to the most. */
export const getAreaWeight = (radius: number): number =>
    radius < USUAL ? (radius / USUAL) ** 2 : Math.min(MOST, 1 + (radius - USUAL) * 0.18);
