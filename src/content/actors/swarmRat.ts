import { inBursts, surround } from '../../sim/api.ts';
import { toRadians } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { defineActor } from '../defineActor.ts';

/**
 * A rat that has learned to live with the Bloom, and the Bloom with it. They come by the dozen and
 * from every side, in bursts, stopping to sniff between them,
 * and charge at whoever is far away. Each falls in a hit or two.
 */
export const swarmRat = defineActor({
    name: 'Bloom Rat',
    model: {
        name: 'rat',
        color: BLOOM_THEME.main,
        height: 0.7,
        length: 1.05,
        fur: 0x9c948a,
        growth: 0.35,
        growthKind: 'fronds',
    },
    vfx: { death: { style: 'spores', theme: BLOOM_THEME, radius: 0.7 } },
    team: 'monsters',
    unitSize: [8, 12],
    radius: 0.36,
    moveSpeed: 5,
    acceleration: 45,
    // Where its charge ends, it stands.
    braking: 150,
    maxHealth: 22,
    skills: ['nip', 'charge'],
    spreads: true,
    think: inBursts(surround(toRadians(50)), [0.6, 1], [0.4, 0.8]),
});
