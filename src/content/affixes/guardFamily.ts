import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Guard: against small hits, against a big one or two, against any now and then, or let them regret it.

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

/** A point of it takes one of damage, as one of health does. */
export const humming = defineAffix({
    ...guard,
    name: 'Humming',
    tiers: [{ level: 1, min: 7, max: 12 }],
    stats: (value) => ({ barrier: value }),
});

export const spiked = defineAffix({
    ...guard,
    name: 'Spiked',
    tiers: [{ level: 1, min: 3, max: 5 }],
    stats: (value) => ({ thorns: value }),
});
