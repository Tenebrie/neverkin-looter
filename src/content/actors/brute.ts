import { brawl, chase } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';
import { toRadians } from '../defineSkill.ts';

/** Slow, large, and hardly impressed by being pushed. */
export const brute = defineActor({
    name: 'Brute',
    model: { name: 'brute', color: 0xb5503c, height: 2.4 },
    team: 'monsters',
    unitSize: 1,
    radius: 0.85,
    moveSpeed: 3.3,
    acceleration: 25,
    // Half a turn takes it 1.5 s, and it swings at whoever is roughly ahead.
    turnSpeed: {
        ...{ most: toRadians(165), gathers: toRadians(290), brakes: toRadians(340) },
        strikesWithin: toRadians(25),
    },
    maxHealth: 210,
    types: { kinetic: 1 },
    // Plated: small hits barely scratch it.
    stats: { armor: 12 },
    skills: ['smash', 'backfist'],
    spreads: true,
    heavy: true,
    stamina: { amount: 13, regainedPerSecond: 0.5, broken: 'broken' },
    think: brawl(chase, 'backfist'),
});
