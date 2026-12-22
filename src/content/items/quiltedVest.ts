import { defineItem } from '../defineItem.ts';

export const quiltedVest = defineItem({
    name: 'Quilted Vest',
    flavor: 'Warm, and better than nothing when something bites.',
    image: {
        alt: 'A padded sleeveless quilted vest seen from the front, as if worn by someone invisible. Faded rust-red cloth with diamond stitching, a few mismatched patches, and a broken zip held shut with a safety pin.',
        style: 'facetedFantasy',
        seed: 31,
        size: 512,
    },
    wornOn: 'torso',
    shape: ['##', '##', '##'],
    drop: 1,
    wornModel: { name: 'vest', color: 0x7f4636, trim: 0x5b6472 },
    icon:
        'M12 4 L20 4 Q24 12 28 4 L36 4 L46 14 L42 26 L38 22 L40 68 L8 68 L10 22 L6 26 L2 14 Z ' +
        'M23 14 L25 14 L25 66 L23 66 Z M12 34 L36 34 L36 36 L12 36 Z M12 50 L36 50 L36 52 L12 52 Z',
    stats: { armor: 6, health: 10 },
});
