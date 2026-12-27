import { defineClass } from '../defineClass.ts';
import { gainSapForFriend, gainSapWhenHurt, raiseSap, SAP_LIMIT } from '../treeSap.ts';

/** A dryad from the deep forests of Poland, with the patience of a tree. */
export const sentinel = defineClass({
    name: 'Sentinel',
    description: 'Hold the front, throw enemies around, and heal what they do to you.',
    look: {
        color: 0x6fca4f,
        light: { color: 0xd8ffa0, intensity: 12, range: 9 },
    },
    vessel: { style: 'sap', buffs: ['sap'], full: SAP_LIMIT },
    bodies: ['cervitaur', 'human'],
    wears: ['ashSpear'],
    stats: {
        attackDamage: 5,
        spellPower: 10,
        criticalChance: 0.05,
        criticalDamage: 0.5,
        thorns: 4,
    },
    skills: [
        'aerialSlam',
        'hindKick',
        'sapflow',
        'stampede',
        'hoofboop',
        'hoofboxing',
        'guardiansFury',
        'naturalNuisance',
        'natureReserve',
    ],
    opensAt: { hindKick: 2, stampede: 3, naturalNuisance: 4, natureReserve: 5 },
    secondary: 'pinningSpear',
    recall: 'recall',
    respawnTime: 2,
    updateSelf: raiseSap,
    dizzyFrom: 'dizzy',
    onHurt: gainSapWhenHurt,
    onFriendHurt: gainSapForFriend,
});
