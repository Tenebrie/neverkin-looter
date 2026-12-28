import { inBursts, surround } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';
import { toRadians } from '../defineSkill.ts';

/**
 * The crowd at the doors on the first day of a sale. They stand among the figures that never moved, and look like them,
 * but for the bags. Then all of them run at once, and freeze, and run. Each breaks in a hit or two.
 */
export const doorbuster = defineActor({
    name: 'Doorbuster',
    model: { name: 'doorbuster', color: 0xb8a8a6, height: 1.8 },
    team: 'monsters',
    unitSize: [8, 12],
    radius: 0.34,
    moveSpeed: 6,
    acceleration: 60,
    // It stops as if someone had switched it off.
    braking: 150,
    maxHealth: 22,
    types: { kinetic: 1 },
    skills: ['bagBump'],
    spreads: true,
    wakeDistance: 7,
    think: inBursts(surround(toRadians(50)), [0.5, 0.9], [0.4, 0.7]),
});
