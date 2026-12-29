import { inBursts, surround } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';
import { toRadians } from '../defineSkill.ts';

/** Evening shoes with nobody in them, by the dozen. They run, stop to tap, and run again, and each falls in a hit or two. */
export const footsteps = defineActor({
    name: 'Footsteps',
    model: { name: 'footsteps', color: 0xf8ecd2, height: 0.5 },
    team: 'monsters',
    unitSize: [8, 12],
    radius: 0.34,
    moveSpeed: 4.8,
    acceleration: 50,
    braking: 120,
    maxHealth: 22,
    skills: ['bagBump'],
    spreads: true,
    think: inBursts(surround(toRadians(50)), [0.6, 1], [0.5, 0.9]),
});
