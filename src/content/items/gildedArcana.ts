import { defineHigherBase } from '../defineHigherBase.ts';
import { tarotDeck } from './tarotDeck.ts';

export const gildedArcana = defineHigherBase(tarotDeck, {
    name: 'Gilded Arcana',
    flavor: 'The first deck told the future. This one gets paid to change it.',
    wornModel: { name: 'gildedArcana', color: 0x17121f, trim: 0xc8963c },
    image: {
        alt: 'A small stack of tall tarot cards standing upright, slightly fanned, cut from black mirrored glass with thick gilded edges. Fine gold lines draw a sun, a moon and an open eye on the front card, which glows faintly violet from within, and a purple silk cord with a small golden tassel is tied around the deck.',
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
});
