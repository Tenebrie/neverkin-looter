import { defineAffix } from '../defineAffix.ts';

/** Vigor: more health. What gives it back is on belts, see `recovery.ts`. */
export const healthy = defineAffix({
    name: 'Healthy',
    kind: 'prefix',
    family: 'vigor',
    rollsOn: { torso: 'any', legs: 'any', back: 'any', waist: 'any', head: 'any' },
    tiers: [{ level: 1, min: 7, max: 12 }],
    grows: true,
    stats: (value) => ({ health: value }),
});
