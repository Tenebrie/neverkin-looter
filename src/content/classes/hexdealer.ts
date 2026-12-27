import { shadeTheme } from '../shadeTheme.ts';
import { defineClass } from '../defineClass.ts';
import { CARD_THEME, HAND_SIZE, shuffleCards } from '../tarotCards.ts';

/** A witch whose spells are gestures, and whose cards are cut from dead screens. */
export const hexdealer = defineClass({
    name: 'Hexdealer',
    description: 'Deal the future, cheat a little, and walk away before it arrives',
    look: {
        color: 0xa868ff,
        light: { color: 0xc9a4ff, intensity: 12, range: 9 },
    },
    theme: shadeTheme(CARD_THEME, { hue: -20, light: 0.04 }),
    vessel: { style: 'hand', buffs: ['moon', 'tower', 'death'], full: HAND_SIZE },
    bodies: ['human', 'cervitaur', 'avian'],
    wears: ['pointedHat', 'tarotDeck'],
    stats: { attackDamage: 5, spellPower: 10, criticalChance: 0.05, criticalDamage: 0.5 },
    skills: [
        'fabulousDraw',
        'judgement',
        'houseOfCards',
        'theWorld',
        'stackTheDeck',
        'pickACard',
        'fiftyTwoPickup',
        'theDevil',
    ],
    opensAt: { judgement: 2, theFool: 2, theWorld: 3, fiftyTwoPickup: 4, theDevil: 5 },
    secondary: 'theSpread',
    otherDodges: ['theFool'],
    recall: 'recall',
    respawnTime: 2,
    updateSelf: shuffleCards,
    dizzyFrom: 'dizzy',
    onHurt(ctx, { source }) {
        ctx.give('fighting');
        if (source !== ctx.self.id) ctx.give('provoked', 1, source);
    },
    onStrike: (ctx) => ctx.give('fighting'),
});
