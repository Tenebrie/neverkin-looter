import { flank } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** A shopping trolley that was never brought back. It trots up from the side, and takes along whoever it can. */
export const stray = defineActor({
    name: 'Stray',
    model: { name: 'stray', color: 0xb6d84a, height: 1.45 },
    team: 'monsters',
    unitSize: 1,
    radius: 0.6,
    moveSpeed: 4.8,
    acceleration: 26,
    turnSpeed: 5,
    maxHealth: 130,
    skills: ['shove', 'checkout'],
    spreads: true,
    think: flank,
});
