import { cervitaurBody } from '../bodies/cervitaurBody.ts';
import { defineActor } from '../defineActor.ts';
import { gainSapForFriend, gainSapWhenHurt, raiseSap, SAP_LIMIT } from '../treeSap.ts';

/** A dryad from the deep forests of Poland, with the body of a deer and the patience of a tree. */
export const briar = defineActor({
    name: 'Briar',
    description: 'Hold the front, throw enemies around, and heal what they do to you.',
    model: {
        name: 'dryad',
        color: 0x6fca4f,
        height: 3.1,
        light: { color: 0xd8ffa0, intensity: 12, range: 9 },
    },
    vessel: { style: 'sap', buffs: ['sap'], full: SAP_LIMIT },
    team: 'players',
    body: cervitaurBody,
    wears: ['ashSpear'],
    radius: 0.6,
    moveSpeed: 7,
    acceleration: 120,
    maxHealth: 140,
    stats: { attackDamage: 2, spellPower: 6, precision: 0.05, ferocity: 0.5 },
    skills: ['spearThrust', 'sapflow', 'hindKick', 'stampede'],
    opensAt: { hindKick: 2, stampede: 3 },
    secondary: 'pinningSpear',
    dodge: 'leap',
    recall: 'recall',
    respawnTime: 2,
    updateSelf: raiseSap,
    dizzyFrom: 'dizzy',
    onHurt: gainSapWhenHurt,
    onFriendHurt: gainSapForFriend,
});
