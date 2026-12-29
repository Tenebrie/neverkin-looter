import { chase, weave } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';
import { toRadians } from '../defineSkill.ts';

/** Two dancers who are one creature, as they always moved together. They never walk, so they come in curves. */
export const couple = defineActor({
    name: 'The Couple',
    model: { name: 'couple', color: 0xe02a3c, height: 2.2 },
    team: 'monsters',
    unitSize: 1,
    radius: 0.6,
    moveSpeed: 4.2,
    acceleration: 26,
    maxHealth: 110,
    skills: ['bagSwing'],
    spreads: true,
    think: weave(chase, toRadians(55), 2.4),
});
