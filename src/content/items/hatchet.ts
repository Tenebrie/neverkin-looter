import { defineItem } from '../defineItem.ts';

/** Meant for firewood. */
export const hatchet = defineItem({
    name: 'Hatchet',
    wornOn: 'weapon',
    shape: ['##', '#.'],
    icon: 'M8 4 L14 4 L14 46 L8 46 Z M14 6 L30 4 Q44 8 46 22 Q36 18 30 20 L14 16 Z',
    damage: { min: 2, max: 4 },
    types: { physical: 1 },
});
