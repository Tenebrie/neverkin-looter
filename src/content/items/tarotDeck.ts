import { defineItem } from '../defineItem.ts';

export const tarotDeck = defineItem({
    name: 'Tarot Deck',
    flavor: 'Cards cut from dead screens. It swings like nothing at all, but spells go through it.',
    wornOn: 'weapon',
    shape: ['#', '#'],
    icon:
        'M3 10 L14 6 L22 36 L11 40 Z M6 12 L18 10 L21 42 L9 44 Z ' +
        'M8 14 L21 14 L21 46 L8 46 Z M12 26 L17 26 L14.5 21 Z M12 30 L17 30 L14.5 35 Z',
    stats: { spellPower: 4 },
});
