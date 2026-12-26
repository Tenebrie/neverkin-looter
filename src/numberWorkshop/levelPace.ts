// How long levels should take, as the user wants it since 2026-12-26: the first one half a rift, and the
// same three rifts each from level 10 on. In between it grows evenly.

const FIRST = 0.5;
const STEADY = 3;
const STEADY_FROM = 10;

/** How many whole rifts of their own level someone clears to leave a level. */
export const getRiftsForLevel = (level: number): number =>
    level >= STEADY_FROM ? STEADY : FIRST + ((STEADY - FIRST) * (level - 1)) / (STEADY_FROM - 1);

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
