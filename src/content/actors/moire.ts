import { humanBody } from '../bodies/humanBody.ts';
import { defineActor } from '../defineActor.ts';
import { RIBBONS } from '../ribbons.ts';

/** What the Bloom remembers of a ballroom's last night: the dress perfectly, and not her face. */
export const moire = defineActor({
    name: 'Moiré',
    description: 'Unwind your dress to tie the fight together, and then pull.',
    model: {
        name: 'dancer',
        color: 0xc4ccff,
        height: 2,
        light: { color: 0xcdd6ff, intensity: 13, range: 9 },
    },
    vessel: { style: 'silk', buffs: ['dressed'], full: RIBBONS },
    team: 'players',
    body: humanBody,
    wears: ['silverNeedle'],
    radius: 0.5,
    moveSpeed: 7,
    acceleration: 120,
    maxHealth: 100,
    stats: { attackDamage: 2, spellPower: 6, precision: 0.05, ferocity: 0.5 },
    skills: ['ribbonLash', 'pirouette', 'pasDeDeux', 'curtainCall'],
    opensAt: { pasDeDeux: 2, curtainCall: 3 },
    secondary: 'stitch',
    dodge: 'glissade',
    recall: 'recall',
    respawnTime: 2,
    ties: { count: RIBBONS, kept: 'dressed', out: 'unwound' },
    dizzyFrom: 'dizzy',
});
