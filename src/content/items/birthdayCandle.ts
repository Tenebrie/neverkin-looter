import { defineAffixAdder } from '../defineAffixAdder.ts';

export const birthdayCandle = defineAffixAdder({
    name: 'Birthday Candle',
    icon: 'M9 10 L15 10 L15 22 L9 22 Z M12 1 Q16 6 12 9 Q8 6 12 1 Z',
    effect: 'Adds a random affix to a legendary item, up to its sixth.',
    flavor: 'It grants wishes, but nobody told it whose.',
    image: {
        alt: 'A single short, thick birthday cake candle standing upright, with orange and white spiral stripes. A big warm teardrop flame burns on its wick, and melted wax runs down its side.',
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
    on: 'legendary',
    drop: 1,
});
