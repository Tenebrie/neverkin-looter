import { chase } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

export const grunt = defineActor({
    look: { color: 0xff5a4f, height: 1.3 },
    team: 'monsters',
    radius: 0.45,
    moveSpeed: 4.5,
    acceleration: 40,
    maxHealth: 30,
    skills: ['claw'],
    spreads: true,
    think: chase,
});
