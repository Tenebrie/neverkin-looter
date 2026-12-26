import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';
import { FEET_SPEED } from '../feetSpeed.ts';

/** A pair, so they go on two feet, or on two hooves. */
export const softBoots = defineItem({
    name: 'Soft Boots',
    wornOn: ['feet', 'hooves'],
    shape: ['##', '##'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    wornModel: { name: 'softBoots', color: 0x6b5d50, trim: 0x4c3f35 },
    icon: 'M4 2 L20 2 L20 28 Q22 30 30 31 Q46 33 46 42 L46 46 L4 46 Z M4 8 L20 8 L20 10 L4 10 Z',
    image: {
        alt: 'A pair of soft, calf-high boots of worn grey-brown suede. Thin flat soles, a folded cuff, and stitched patches at the toes.',
        style: 'facetedFantasy',
        seed: 11,
        size: 512,
    },
    stats: { movementSpeed: FEET_SPEED, armor: 2 },
});
