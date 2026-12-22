/** How many levels it takes for power to double. */
const DOUBLING = 10;

/**
 * What everything that grows with level is multiplied by: 1 at level 1, and twice as much every 10
 * levels. Only for amounts, such as health and damage. Percentages, durations and distances already
 * grow with what they multiply.
 */
export const getPowerFactor = (level: number): number => 2 ** ((level - 1) / DOUBLING);
