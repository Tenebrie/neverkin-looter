import { defineItem } from '../defineItem.ts';

/** From before the magic came back, when fires were only fires. */
export const firefightersCoat = defineItem({
    name: 'Firefighter’s Coat',
    wornOn: 'torso',
    shape: ['##', '##', '##'],
    icon:
        'M14 4 L22 4 Q24 10 26 4 L34 4 L46 16 L44 42 L38 40 L40 70 L8 70 L10 40 L4 42 L2 16 Z ' +
        'M10 46 L38 46 L38 50 L10 50 Z M10 58 L38 58 L38 62 L10 62 Z M23 12 L25 12 L25 68 L23 68 Z',
    stats: { armor: 4, fireResistance: 60, fortitude: 0.25 },
});
