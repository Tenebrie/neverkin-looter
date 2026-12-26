import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

/** A strap across a deer's back, and a bag on each side. Only for those who have such a back. */
export const saddlebags = defineItem({
    name: 'Saddlebags',
    wornOn: 'back',
    shape: ['###', '###'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    icon:
        'M6 6 Q36 -2 66 6 L66 14 Q36 8 6 14 Z M2 14 L22 14 L22 44 Q12 47 2 44 Z ' +
        'M50 14 L70 14 L70 44 Q60 47 50 44 Z M2 22 L22 22 L22 24 L2 24 Z M50 22 L70 22 L70 24 L50 24 Z',
    image: {
        alt: 'A pair of worn brown leather saddlebags: a wide leather strap over the top, and a big bag hanging from each end, their flaps closed with buckles, scuffed and patched.',
        style: 'facetedFantasy',
        seed: 12,
        size: 512,
    },
    wornModel: { name: 'saddlebags', color: 0x8a5a34 },
    stats: { armor: 2 },
});
