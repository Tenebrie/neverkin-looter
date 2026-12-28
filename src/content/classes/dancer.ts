import { shadeTheme } from '../shadeTheme.ts';
import { defineClass } from '../defineClass.ts';
import { RIBBONS, SILK_THEME } from '../ribbons.ts';

/** What the Bloom remembers of a ballroom's last night: the dress perfectly, and not her face. */
export const dancer = defineClass({
    name: 'Dancer',
    description: 'Unwind your dress to tie the fight together, and then pull',
    look: {
        color: 0xc4ccff,
        light: { color: 0xcdd6ff, intensity: 13, range: 9 },
    },
    theme: shadeTheme(SILK_THEME, { hue: -42, light: 0.02 }),
    vessel: { style: 'silk', buffs: ['dressed'], full: RIBBONS },
    bodies: ['human', 'avian'],
    wears: ['silverNeedle'],
    // What is left of a ball gown, and leggings to run in. A foil wants the other hand empty, as it swings for two.
    firstLoot: [
        { kind: 'galaFascinator', affixes: [{ id: 'mighty' }] },
        { kind: 'galaGown', affixes: [{ id: 'healthy' }] },
        { kind: 'ropeBelt', affixes: [{ id: 'rested' }] },
        { kind: 'galaGloves', affixes: [{ id: 'precise' }] },
        { kind: 'galaSkirt', affixes: [{ id: 'humming' }] },
        { kind: 'galaHeels', affixes: [{ id: 'quick' }] },
        { kind: 'fencingFoil' },
    ],
    stats: { attackDamage: 5, spellPower: 10, criticalChance: 0.05, criticalDamage: 0.5 },
    skills: [
        'ribbonLash',
        'pirouette',
        'pasDeDeux',
        'curtainCall',
        'stitch',
        'chasse',
        'fanDance',
        'costumeChange',
    ],
    opensAt: { pasDeDeux: 2, glissade: 3, curtainCall: 4, fanDance: 6, costumeChange: 8 },
    secondary: 'heartstrings',
    otherDodges: ['glissade'],
    recall: 'recall',
    respawnTime: 2,
    ties: { count: RIBBONS, usual: 'held', kept: 'dressed', out: 'unwound' },
    dizzyFrom: 'dizzy',
});
