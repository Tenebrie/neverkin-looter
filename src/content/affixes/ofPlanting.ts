import { defineAffix } from '../defineAffix.ts';

/** How long one has to stand, in seconds, as the glossary says of being stationary. */
const PLANTED = 1;

/** Rhythm: rewards standing your ground, the opposite of the Sidestep. */
export const ofPlanting = defineAffix({
    name: 'of Planting',
    kind: 'suffix',
    family: 'planting',
    rollsOn: { torso: 'any', legs: 'any', feet: 'any', hooves: 'any', weapon: 'any' },
    tiers: [{ level: 1, min: 8, max: 8 }],
    grows: true,
    when: {
        text: 'Gain {stat} while [[stationary]].',
        holds: ({ stillFor }) => stillFor >= PLANTED,
        stats: (value) => ({ armor: value, precision: 0.1 }),
    },
});
