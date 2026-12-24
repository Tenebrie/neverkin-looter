import { defineAffix } from '../defineAffix.ts';
import { STATIONARY } from '../gameWords.ts';

/** The precision that comes with each point of armor, which is what it rolls. */
const PRECISION_PER_ARMOR = 1.25;

/** Rhythm: rewards standing your ground, the opposite of the Sidestep. */
export const ofPlanting = defineAffix({
    name: 'of Planting',
    kind: 'suffix',
    family: 'planting',
    rollsOn: { torso: 'any', legs: 'any', feet: 'any', hooves: 'any', weapon: 'any' },
    tiers: [{ level: 1, min: 8, max: 8 }],
    grows: true,
    when: {
        text: 'Gain {stat} while [[stationary]]',
        holds: ({ stillFor }) => stillFor >= STATIONARY,
        stats: (value) => ({ armor: value, precision: Math.round(value * PRECISION_PER_ARMOR) }),
    },
});
