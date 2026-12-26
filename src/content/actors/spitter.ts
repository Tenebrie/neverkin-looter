import { keepDistance } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** Stays out of reach and spits at your feet. Harmless once someone gets to it. */
export const spitter = defineActor({
    name: 'Spitter',
    model: { name: 'spitter', color: 0x8fc93a, height: 1.5 },
    team: 'monsters',
    unitSize: [1, 3],
    radius: 0.5,
    moveSpeed: 3.8,
    acceleration: 30,
    maxHealth: 65,
    // It lives on what it spits.
    types: { nature: 1 },
    stats: { natureResistance: 60 },
    skills: ['spit'],
    spreads: true,
    think: keepDistance(5.5),
});
