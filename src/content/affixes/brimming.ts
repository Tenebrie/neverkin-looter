import { defineAffix } from '../defineAffix.ts';

/**
 * Overflow: what is too much for a buildup isn't lost. It hardly matters to quick, small hits, and gives heavy
 * weapons something of their own. Values are in percent.
 */
export const brimming = defineAffix({
    name: 'Brimming',
    kind: 'prefix',
    family: 'overflow',
    rollsOn: { weapon: 'any' },
    tiers: [
        { level: 1, min: 5, max: 15 },
        { level: 6, min: 10, max: 20 },
    ],
    stats: (value) => ({ buildUpKept: value / 100 }),
    details: 'Waits while they are Dazed, Frozen, Airborne or Stunned',
});
