import { defineAffix } from '../defineAffix.ts';

/**
 * Overflow: what is too much for a buildup isn't lost. It hardly matters to quick, small hits, and gives heavy
 * weapons something of their own. Values are in percent. It was the prefix Brimming.
 */
export const brimming = defineAffix({
    name: 'of the Brim',
    kind: 'suffix',
    family: 'overflow',
    rollsOn: { weapon: 'any' },
    tiers: [
        { level: 1, min: 5, max: 15 },
        { level: 6, min: 16, max: 20 },
    ],
    stats: (value) => ({ buildUpKept: value / 100 }),
    details: 'If the enemy is Dazed, Frozen, Airborne or Stunned, it counts once that is over',
});
