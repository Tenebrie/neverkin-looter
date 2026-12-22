import { humanBody } from '../bodies/humanBody.ts';
import { defineActor } from '../defineActor.ts';

export const player = defineActor({
    name: 'Prototype',
    model: {
        name: 'capsule',
        color: 0x4fd8ff,
        height: 1.8,
        light: { color: 0x9fdcff, intensity: 12, range: 9 },
    },
    team: 'players',
    body: humanBody,
    radius: 0.5,
    moveSpeed: 7,
    acceleration: 120,
    maxHealth: 100,
    stats: { attackDamage: 8, spellPower: 10, precision: 0.05, ferocity: 0.5 },
    // The last two are here to try out longer skills.
    skills: ['strike', 'jumpingGrenade', 'leechBomb'],
    dodge: 'dodgeRoll',
    recall: 'recall',
    respawnTime: 2,
});
