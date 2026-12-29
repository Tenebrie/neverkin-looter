import { keepDistance } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** Someone from the dining saloon, with a crab for a head. He keeps out of the fight, and serves from there. */
export const waiter = defineActor({
    name: 'The Waiter',
    model: { name: 'waiter', color: 0xf0402a, height: 2.45 },
    team: 'monsters',
    unitSize: 2,
    radius: 0.42,
    moveSpeed: 3.2,
    acceleration: 24,
    maxHealth: 60,
    skills: ['spit'],
    spreads: true,
    think: keepDistance(6),
});
