import { chase } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** A grunt gone cold. Its claws chill, so that a crowd of them slows you down until you can't escape. */
export const rimeling = defineActor({
    name: 'Rimeling',
    model: { name: 'rimeling', color: 0x8fd8ff, height: 1.3 },
    team: 'monsters',
    unitSize: [1, 3],
    radius: 0.45,
    moveSpeed: 4.2,
    acceleration: 40,
    maxHealth: 42,
    types: { cold: 1 },
    stats: { coldResistance: 50 },
    skills: ['claw'],
    spreads: true,
    think: chase,
});
