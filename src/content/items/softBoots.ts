import { defineItem } from '../defineItem.ts';

/** A pair, so they go on two feet, or on two hooves. */
export const softBoots = defineItem({
    name: 'Soft Boots',
    wornOn: ['feet', 'hooves'],
    shape: ['#.', '##'],
    icon: 'M4 2 L20 2 L20 28 Q22 30 30 31 Q46 33 46 42 L46 46 L4 46 Z M4 8 L20 8 L20 10 L4 10 Z',
    stats: { armor: 2 },
});
