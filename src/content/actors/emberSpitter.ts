import { keepDistance } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** A spitter that ate something burning. What it spits sets you alight and softens your armor. */
export const emberSpitter = defineActor({
    name: 'Ember Spitter',
    model: { name: 'spitter', color: 0xff7a2a, height: 1.5, stove: true },
    team: 'monsters',
    unitSize: [1, 3],
    radius: 0.5,
    moveSpeed: 3.8,
    acceleration: 30,
    maxHealth: 65,
    types: { fire: 1 },
    stats: { fireResistance: 60 },
    skills: ['spit'],
    spreads: true,
    think: keepDistance(5.5),
});
