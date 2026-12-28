import { chase } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** A sofa bed that has stood on display for too long. It waddles up to whoever could use a rest. */
export const floorModel = defineActor({
    name: 'Floor Model',
    model: { name: 'floorModel', color: 0xd08462, height: 1.35 },
    team: 'monsters',
    unitSize: 1,
    radius: 0.95,
    moveSpeed: 2.9,
    acceleration: 20,
    // It is much wider than it is long.
    turnSpeed: 3.2,
    maxHealth: 250,
    types: { kinetic: 1 },
    skills: ['unfold'],
    spreads: true,
    heavy: true,
    stamina: { amount: 13, regainedPerSecond: 0.5, broken: 'broken' },
    think: chase,
});
