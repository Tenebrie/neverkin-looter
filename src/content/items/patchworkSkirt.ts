import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

export const patchworkSkirt = defineItem({
    name: 'Patchwork Skirt',
    wornOn: 'legs',
    shape: ['##', '##', '##'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    wornModel: { name: 'patchworkSkirt', color: 0x50607a, trim: 0x9a7358 },
    icon:
        'M12 4 L36 4 L38 10 L46 44 Q24 48 2 44 L10 10 Z M11 9 L37 9 L37 11 L11 11 Z ' +
        'M17 13 L19 13 L15 43 L13 43 Z M29 13 L31 13 L35 43 L33 43 Z M16 27 L32 27 L32 29 L16 29 Z',
    image: {
        alt: 'A long, full skirt sewn from mismatched patches: faded denim, green corduroy, a flowered curtain, red wool and a piece of an old map, joined with thick, uneven stitches in bright thread. A wide drawstring waist, and a hem that hangs a little crooked.',
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
    stats: { armor: 3, health: 5 },
});
