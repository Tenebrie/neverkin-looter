import type { AffixFamily } from '../defineAffix.ts';
import { defineAffix } from '../defineAffix.ts';

// Lightning: where it hits harder, on the one it strikes or on those around. Whoever's hit completes the
// buildup makes the lightning, so theirs counts. Values are in percent.

const lightning = {
    kind: 'suffix',
    family: 'lightning',
    rollsOn: { weapon: ['static'], hands: 'any', head: 'any' },
} as const satisfies AffixFamily;

export const ofTheLightningRod = defineAffix({
    ...lightning,
    name: 'of the Lightning Rod',
    tiers: [
        { level: 1, min: 15, max: 20 },
        { level: 6, min: 21, max: 30 },
    ],
    stats: (value) => ({ strikeOnTarget: value / 100 }),
});

/** Twice as much, as those around only take a share of it. */
export const ofTheExtensionCord = defineAffix({
    ...lightning,
    name: 'of the Extension Cord',
    tiers: [
        { level: 1, min: 30, max: 40 },
        { level: 6, min: 41, max: 60 },
    ],
    stats: (value) => ({ strikeNearby: value / 100 }),
});
