import { defineAffixAdder } from '../defineAffixAdder.ts';

export const nameTag = defineAffixAdder({
    name: 'Blank Name Tag',
    icon: 'M9 2 L15 2 L15 6 L9 6 Z M2 7 L22 7 L22 20 L2 20 Z M5 11 L19 11 L19 17 L5 17 Z',
    effect: 'Adds a random affix to a common item, which makes it magic.',
    flavor: 'It asks everything it meets who it is, and believes the answer.',
    image: {
        alt: 'A plain name badge for a visitor, standing upright: a wide white rectangular card in a clear plastic holder, with a thick bright blue band along its top edge, and a metal clip on top. The card is empty.',
        style: 'facetedFantasy',
        seed: 2,
        size: 512,
    },
    on: 'common',
    drop: 5,
});
