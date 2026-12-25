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
        { level: 1, min: 40, max: 60 },
        { level: 6, min: 50, max: 80 },
    ],
    stats: (value) => ({ buildUpKept: value / 100 }),
    details: 'While someone has what it built up to, the rest waits, and nothing adds to it',
});
