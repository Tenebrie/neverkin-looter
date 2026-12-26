import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

export const pointedHat = defineItem({
    name: 'Pointed Hat',
    flavor: 'The witch’s own. It has seen better days, and it bends at the tip.',
    image: {
        alt: 'A tall, wide-brimmed witch’s hat of faded dark purple felt, patched and mended with visible stitches, standing upright and seen straight from the front, its wide brim level, its pointed tip bent over to the left.',
        style: 'facetedFantasy',
        seed: 51,
        size: 512,
    },
    wornOn: 'head',
    shape: ['##', '##'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    icon: 'M2 40 Q24 32 46 40 Q24 47 2 40 Z M9 38 L15 14 Q16 4 23 3 Q18 8 19 15 L31 37 Z',
    wornModel: { name: 'pointedHat', color: 0x3a2560 },
    stats: { armor: 2, coldResistance: 20 },
});
