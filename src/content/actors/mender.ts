import { hideBehindFriends } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** Never attacks, but makes everyone in front of it harder to kill. */
export const mender = defineActor({
    name: 'Mender',
    model: {
        name: 'mender',
        color: 0x2f9c8c,
        height: 2.1,
        light: { color: 0x3fe0c0, intensity: 10, range: 6 },
    },
    team: 'monsters',
    unitSize: 1,
    radius: 0.45,
    moveSpeed: 4.6,
    acceleration: 30,
    maxHealth: 85,
    skills: ['shieldFriends'],
    spreads: true,
    think: hideBehindFriends(1.6),
});
