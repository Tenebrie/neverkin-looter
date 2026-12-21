import { defineItem } from '../defineItem.ts';

export const ropeBelt = defineItem({
    name: 'Rope Belt',
    flavor: 'Holds things up, and things on.',
    wornOn: 'waist',
    shape: ['###'],
    icon:
        'M2 9 Q36 4 70 9 L70 14 Q36 9 2 14 Z M30 9 A6 6 0 1 0 42 9 A6 6 0 1 0 30 9 Z ' +
        'M32 13 L28 22 L31 22 L35 14 Z M40 13 L44 22 L41 22 L37 14 Z',
    stats: { armor: 1 },
});
