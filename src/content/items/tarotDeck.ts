import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

export const tarotDeck = defineItem({
    name: 'Tarot Deck',
    flavor: 'Cards cut from dead screens. It swings like nothing at all, but spells go through it.',
    image: {
        alt: 'A small stack of tall tarot cards standing upright, slightly fanned, cut by hand from the dark glass of old phone screens, their edges rough. Faint painted symbols and the shimmer of dead pixels show on them, and a frayed ribbon is tied around the deck.',
        style: 'facetedFantasy',
        seed: 31,
        size: 512,
    },
    wornOn: 'weapon',
    shape: ['#', '#'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    icon:
        'M3 10 L14 6 L22 36 L11 40 Z M6 12 L18 10 L21 42 L9 44 Z ' +
        'M8 14 L21 14 L21 46 L8 46 Z M12 26 L17 26 L14.5 21 Z M12 30 L17 30 L14.5 35 Z',
    wornModel: { name: 'tarotDeck', color: 0x171b26, trim: 0x9a7350 },
    weapon: {
        ...{ kind: 'tarotDeck', fights: 'mixed', power: 'spell' },
        damage: { min: 3, max: 4 },
        speed: 1.1,
    },
    // There is still something left in the glass.
    weakType: 'static',
    stats: { spellPower: 4 },
});
