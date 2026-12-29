import { chase } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** A trunk that nobody collected, with a walrus in it. It passes for luggage until someone comes close. */
export const steamerTrunk = defineActor({
    name: 'The Steamer Trunk',
    model: { name: 'steamerTrunk', color: 0xb27668, height: 1.65 },
    team: 'monsters',
    unitSize: 1,
    radius: 0.8,
    moveSpeed: 2.6,
    acceleration: 20,
    turnSpeed: 3.5,
    maxHealth: 230,
    skills: ['bite'],
    spreads: true,
    heavy: true,
    stamina: { amount: 13, regainedPerSecond: 0.5, broken: 'broken' },
    wakeDistance: 5,
    think: chase,
});
