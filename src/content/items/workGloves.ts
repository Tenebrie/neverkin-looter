import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

export const workGloves = defineItem({
    name: 'Work Gloves',
    image: {
        alt: 'A pair of worn grey canvas work gloves with leather palms, side by side, caked with dried mud and mended with patches at the fingertips.',
        style: 'facetedFantasy',
        seed: 2,
        size: 512,
    },
    wornOn: 'hands',
    shape: ['##', '##'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    wornModel: { name: 'workGloves', color: 0x7c7a72, trim: 0x5e4630 },
    icon:
        'M4 22 L4 10 L6 4 L8 10 L9 3 L11 10 L12 3 L14 10 L15 4 L17 11 L20 8 L21 10 L17 17 L16 22 Z ' +
        'M44 22 L44 10 L42 4 L40 10 L39 3 L37 10 L36 3 L34 10 L33 4 L31 11 L28 8 L27 10 L31 17 L32 22 Z',
    stats: { armor: 1, attackDamage: 1 },
});
