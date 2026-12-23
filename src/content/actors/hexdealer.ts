import { humanBody } from '../bodies/humanBody.ts';
import { defineActor } from '../defineActor.ts';
import { HAND_SIZE, shuffleCards } from '../tarotCards.ts';

/** A witch whose spells are gestures, and whose cards are cut from dead screens. */
export const hexdealer = defineActor({
    name: 'Hexdealer',
    description: 'Draw cards, throw them, and walk away before they go off.',
    model: {
        name: 'witch',
        color: 0xa868ff,
        height: 2,
        light: { color: 0xc9a4ff, intensity: 12, range: 9 },
    },
    vessel: { style: 'hand', buffs: ['moon', 'tower', 'death'], full: HAND_SIZE },
    team: 'players',
    body: humanBody,
    wears: ['pointedHat', 'tarotDeck'],
    radius: 0.5,
    moveSpeed: 7,
    acceleration: 120,
    maxHealth: 100,
    stats: { attackDamage: 2, spellPower: 10, precision: 0.05, ferocity: 0.5 },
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
