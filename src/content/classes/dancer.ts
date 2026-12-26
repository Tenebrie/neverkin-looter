import { defineClass } from '../defineClass.ts';
import { RIBBONS } from '../ribbons.ts';

/** What the Bloom remembers of a ballroom's last night: the dress perfectly, and not her face. */
export const dancer = defineClass({
    name: 'Dancer',
    description: 'Unwind your dress to tie the fight together, and then pull.',
    look: {
        color: 0xc4ccff,
        light: { color: 0xcdd6ff, intensity: 13, range: 9 },
    },
    vessel: { style: 'silk', buffs: ['dressed'], full: RIBBONS },
    bodies: ['human'],
    wears: ['silverNeedle'],
    stats: { attackDamage: 5, spellPower: 10, criticalChance: 0.05, criticalDamage: 0.5 },
    skills: ['ribbonLash', 'pirouette', 'pasDeDeux', 'curtainCall'],
    opensAt: { pasDeDeux: 2, glissade: 2, curtainCall: 3 },
    secondary: 'stitch',
    otherDodges: ['glissade'],
    recall: 'recall',
    respawnTime: 2,
    ties: { count: RIBBONS, kept: 'dressed', out: 'unwound' },
    dizzyFrom: 'dizzy',
});
