import { chase } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** Slow, large, and hardly impressed by being pushed. */
export const brute = defineActor({
    name: 'Brute',
    model: { name: 'brute', color: 0xb5503c, height: 2.4 },
    team: 'monsters',
    unitSize: 1,
    radius: 0.85,
    moveSpeed: 3.3,
    acceleration: 25,
    // Heavy, so it comes round more slowly than the rest.
    turnSpeed: 4,
    maxHealth: 210,
    types: { kinetic: 1 },
    // Plated: small hits barely scratch it.
    stats: { armor: 12 },
    skills: ['smash'],
    spreads: true,
    heavy: true,
    stamina: { amount: 13, regainedPerSecond: 0.5, broken: 'broken' },
    think: chase,
});
