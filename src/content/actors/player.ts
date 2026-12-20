import { defineActor } from '../defineActor.ts';

export const player = defineActor({
    name: 'Prototype',
    description: 'The first skills we made, until there are more classes.',
    look: {
        color: 0x4fd8ff,
        height: 1.8,
        light: { color: 0x9fdcff, intensity: 12, range: 9 },
    },
    team: 'players',
    radius: 0.5,
    moveSpeed: 8,
    acceleration: 120,
    maxHealth: 100,
    critical: { chance: 0.05, bonus: 0.5 },
    // The last two are here to try out longer skills.
    skills: ['strike', 'jumpingGrenade', 'leechBomb'],
    dodge: 'dodgeRoll',
    recall: 'recall',
    respawnTime: 2,
});
