import { chase } from '../../sim/api.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { defineActor } from '../defineActor.ts';

/**
 * A dock rat that the Bloom took before it grew up. It walks rather than runs, but charges at
 * whoever is far away, and rears up before it does anything, so it is the first thing anyone learns to fight.
 */
export const runt = defineActor({
    name: 'Bloom Runt',
    model: {
        name: 'rat',
        color: BLOOM_THEME.main,
        height: 0.8,
        length: 1.25,
        fur: 0xaa9a86,
        growth: 0.55,
        growthKind: 'fronds',
    },
    vfx: { death: { style: 'spores', theme: BLOOM_THEME, radius: 0.9 } },
    team: 'monsters',
    unitSize: [1, 3],
    radius: 0.42,
    moveSpeed: 3,
    acceleration: 25,
    // Where its charge ends, it stands.
    braking: 150,
    maxHealth: 50,
    skills: ['bite', 'charge'],
    spreads: true,
    think: chase,
});
