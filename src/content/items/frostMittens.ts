import { defineItem } from '../defineItem.ts';

export const frostMittens = defineItem({
    name: 'Frost Mittens',
    flavor: 'Lined with something that stays cold, so whatever they touch does too.',
    image: {
        alt: 'A pair of thick knitted wool mittens in faded pale blue, side by side, darned in places, with fleece cuffs. Frost crusts their tips, and a faint cold mist rises from them.',
        style: 'facetedFantasy',
        seed: 31,
        size: 512,
    },
    wornOn: 'hands',
    shape: ['##', '##'],
    drop: 1,
    wornModel: { name: 'mittens', color: 0x7d9cb0, trim: 0xc4c8c8 },
    icon:
        'M4 22 L4 8 Q4 2 10 2 Q16 2 16 8 L16 12 L19 9 Q22 9 20 14 L16 22 Z ' +
        'M44 22 L44 8 Q44 2 38 2 Q32 2 32 8 L32 12 L29 9 Q26 9 28 14 L32 22 Z ' +
        'M4 17 L16 17 L16 19 L4 19 Z M32 17 L44 17 L44 19 L32 19 Z',
    stats: { armor: 1, coldResistance: 10 },
    types: { cold: 0.5 },
});
