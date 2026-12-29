import { definePlayerSkill, CAST_PACE, toRadians } from '../defineSkill.ts';
import { CARD_VARIANTS, countCards, HOUSE, tarotBuffs } from '../tarotCards.ts';

/** Her hand stands around her, and falls on whoever knocks. */
export const houseOfCards = definePlayerSkill({
    name: 'House of Cards',
    description: () =>
        `Your cards circle you for ${HOUSE.seconds} s, and each takes ${HOUSE.softens * 100}% off the damage you take. Cards you draw meanwhile join them.\nWhen an enemy hits you, a card jumps out of your hand at them.`,
    icon: tarotBuffs.houseOfCards.icon,
    theme: tarotBuffs.houseOfCards.theme,
    vfx: { cast: 'nova', pose: 'castOnSelf', sound: 'cardThrow', variants: CARD_VARIANTS },
    category: 'support',

    windup: 0.12,
    recovery: 0.24,
    cooldown: 14,
    moveFactor: CAST_PACE,
    area: { range: 1.6, arc: toRadians(360) },
    canUse: (self) => countCards(self) > 0,
    changeSelf: (self) => self.give('houseOfCards'),
    execute() {},
});
