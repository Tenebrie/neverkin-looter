import { chase } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

export const grunt = defineActor({
    name: 'Grunt',
    model: { name: 'dockworker', color: 0xff5a4f, height: 1.5 },
    team: 'monsters',
    unitSize: [1, 3],
    radius: 0.45,
    moveSpeed: 4.5,
    acceleration: 40,
    maxHealth: 80,
    skills: ['claw'],
    spreads: true,
    think: chase,
});
