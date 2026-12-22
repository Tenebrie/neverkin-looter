import { keepDistance } from '../../sim/api.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { defineActor } from '../defineActor.ts';

/**
 * A rat whose growth hardened into spines. It keeps away, and when it turns its back on you, it is
 * about to shake them loose at you.
 */
export const quillRat = defineActor({
    name: 'Quill Rat',
    model: {
        name: 'rat',
        color: BLOOM_THEME.main,
        height: 0.95,
        length: 1.45,
        fur: 0xa68a6c,
        growth: 1,
        growthKind: 'quills',
    },
    vfx: { death: { style: 'spores', theme: BLOOM_THEME, radius: 1 } },
    team: 'monsters',
    unitSize: [1, 3],
    radius: 0.48,
    moveSpeed: 3.6,
    acceleration: 30,
    maxHealth: 30,
    skills: ['quillVolley'],
    spreads: true,
    think: keepDistance(5),
});
