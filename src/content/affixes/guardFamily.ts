import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Guard: against small hits, against a big one or two, against any in a long fight, or let them regret it.

const guard = {
    kind: 'prefix',
    family: 'guard',
    rollsOn: { torso: 'any', legs: 'any', back: 'any' },
    grows: true,
} as const satisfies AffixFamily;

export const sturdy = defineAffix({
    ...guard,
    name: 'Sturdy',
    tiers: [{ level: 1, min: 3, max: 5 }],
    stats: (value) => ({ armor: value }),
});

/** Stronger charges. It is enough by itself to have some, see `EVASION`. */
export const slippery = defineAffix({
    ...guard,
    name: 'Slippery',
    tiers: [{ level: 1, min: 2, max: 4 }],
    stats: (value) => ({ evasion: value }),
});

/** Where the barrier settles, so a fifth of it comes back every second, see `BARRIER`. */
export const humming = defineAffix({
    ...guard,
    name: 'Humming',
    tiers: [{ level: 1, min: 2, max: 4 }],
    stats: (value) => ({ barrier: value }),
});

export const spiked = defineAffix({
    ...guard,
    name: 'Spiked',
    tiers: [{ level: 1, min: 3, max: 5 }],
    stats: (value) => ({ thorns: value }),
});
