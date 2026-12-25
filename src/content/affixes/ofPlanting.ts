import { defineAffix } from '../defineAffix.ts';

/** The precision that comes with each point of armor, which is what it rolls. */
const PRECISION_PER_ARMOR = 0.625;

/** Rhythm: rewards standing your ground, the opposite of the Sidestep. */
export const ofPlanting = defineAffix({
    name: 'of Planting',
    kind: 'suffix',
    family: 'planting',
    rollsOn: { torso: 'any', legs: 'any', feet: 'any', hooves: 'any', weapon: 'any' },
    tiers: [{ level: 1, min: 8, max: 8 }],
    grows: true,
    when: {
        text: '{stat} while [[stationary]]',
        holds: ({ isStationary }) => isStationary,
        stats: (value) => ({ armor: value, precision: Math.round(value * PRECISION_PER_ARMOR) }),
    },
});
