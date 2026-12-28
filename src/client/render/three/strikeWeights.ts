import { tunable } from '../../tuning.ts';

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

const starts = tunable('floor.starts', 1, {
    least: 0.1,
    most: 16,
    help: 'How strong a slam is that only leaves hairlines, where 1 is one with a plain weapon',
});
const full = tunable('floor.full', 2.5, {
    least: 0.2,
    most: 64,
    help: 'How strong a slam is that breaks the floor well. Beyond that, it breaks only a little more',
});
/** How far beyond that it goes at most. */
const MOST_FORCE = 1.35;

/**
 * How much a slam of this strength breaks: 0 for hairlines, and 1 for all that a floor usually takes. Each doubling adds
 * the same, so that one sees it from the first good weapon to the last.
 */
export function getForce(strength: number): number {
    // Tuned the wrong way round, it is all or nothing.
    const range = Math.log(Math.max(full.value / starts.value, 1.01));
    const force = Math.log(Math.max(strength, 0.001) / starts.value) / range;
    return Math.min(MOST_FORCE, Math.max(0, force));
}
