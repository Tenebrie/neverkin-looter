import { defineClass } from '../defineClass.ts';
import { HAND_SIZE, shuffleCards } from '../tarotCards.ts';

/** A witch whose spells are gestures, and whose cards are cut from dead screens. */
export const hexdealer = defineClass({
    name: 'Hexdealer',
    description: 'Draw cards, throw them, and walk away before they go off.',
    look: {
        color: 0xa868ff,
        light: { color: 0xc9a4ff, intensity: 12, range: 9 },
    },
    vessel: { style: 'hand', buffs: ['moon', 'tower', 'death'], full: HAND_SIZE },
    bodies: ['human'],
    wears: ['pointedHat', 'tarotDeck'],
    stats: { attackDamage: 2, spellPower: 10, criticalChance: 0.05, criticalDamage: 0.5 },
    skills: ['fabulousDraw', 'wither', 'judgement', 'theDevil'],
    opensAt: { judgement: 2, theDevil: 3 },
    secondary: 'theSpread',
    dodge: 'dodgeRoll',
    recall: 'recall',
    respawnTime: 2,
    updateSelf: shuffleCards,
    dizzyFrom: 'dizzy',
    onHurt: (ctx) => ctx.give('fighting'),
    onStrike: (ctx) => ctx.give('fighting'),
});
