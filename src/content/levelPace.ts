// How long levels should take: the first comes within a rift, and from level 10 on each takes the same three rifts. It
// grows slowly at first, so that a class has all its skills at level 5 after two rifts. The user found
// the first levels too slow on 2026-12-28, when that took four rifts and an hour.

const FIRST = 0.3;
const STEADY = 3;
const STEADY_FROM = 10;
/** 1 grows evenly, and more keeps the first levels short for longer. */
const BEND = 1.5;

/** How many whole rifts of their own level someone clears to leave a level. */
export const getRiftsForLevel = (level: number): number =>
    level >= STEADY_FROM
        ? STEADY
        : FIRST + (STEADY - FIRST) * ((level - 1) / (STEADY_FROM - 1)) ** BEND;

/** How many rifts someone has cleared when they reach a level. */
export const getRiftsUntil = (level: number): number =>
    Array.from({ length: level - 1 }, (_, index) => getRiftsForLevel(index + 1)).reduce(
        (sum, rifts) => sum + rifts,
        0,
    );

/** Absorbs floating point error. */
const TINY = 1e-9;

/** The level of someone who has cleared so many rifts. */
export function getLevelAfter(rifts: number): number {
    let level = 1;
    let left = rifts + TINY;
    while (left >= getRiftsForLevel(level)) left -= getRiftsForLevel(level++);
    return level;
}
