import { shadeTheme } from '../../shadeTheme.ts';
import { CAST_PACE, definePlayerSkill, toRadians } from '../../defineSkill.ts';
import { CARD_THEME, countCards, stackHand } from '../../tarotCards.ts';

/** The oldest trick there is. */
export const stackTheDeck = definePlayerSkill({
    name: 'Stack the Deck',
    description: () =>
        'Turn every card in your hand into the one you hold most of, or a random one of them if tied',
    icon: 'M4 17 L12 21 L20 17 L20 19.5 L12 23.5 L4 19.5 Z M4 12.5 L12 16.5 L20 12.5 L20 15 L12 19 L4 15 Z M12 1 L21 6.5 L12 12 L3 6.5 Z',
    theme: shadeTheme(CARD_THEME, { hue: -13, light: 0.02 }),
    vfx: { cast: 'custom', pose: 'flourish', sound: 'cardThrow' },
    category: 'utility',
    isUnfinished: true,

    windup: 0.12,
    recovery: 0.24,
    cooldown: 10,
    moveFactor: CAST_PACE,
    area: { range: 1.6, arc: toRadians(200) },
    canUse: (self) => countCards(self) > 1,
    changeSelf: stackHand,
    execute() {},
});
