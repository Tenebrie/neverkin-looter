/** Every so many levels, power doubles. */
export const LEVELS_TO_DOUBLE = 10;

/**
 * What a level multiplies amounts by, such as health, damage and flat affixes: 1 at level 1, 2 at
 * level 11. Percentages, durations, distances and counts don't scale, because they already grow with
 * what they multiply.
 */
export const getPowerFactor = (level: number): number => 2 ** ((level - 1) / LEVELS_TO_DOUBLE);
