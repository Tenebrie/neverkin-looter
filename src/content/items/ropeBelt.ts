import { FIRST_LEVELS } from '../defineHigherBase.ts';
import { defineItem } from '../defineItem.ts';

export const ropeBelt = defineItem({
    name: 'Rope Belt',
    image: {
        alt: 'A belt of thick, frayed hemp rope closed into a ring and seen straight from the front, knotted at the front with two short frayed ends hanging down, and two iron rings tied onto it.',
        style: 'facetedFantasy',
        seed: 52,
        size: 512,
    },
    wornOn: 'waist',
    shape: ['###'],
    drop: 1,
    dropLevels: FIRST_LEVELS,
    wornModel: { name: 'ropeBelt', color: 0x9a8258 },
    icon:
        'M2 9 Q36 4 70 9 L70 14 Q36 9 2 14 Z M30 9 A6 6 0 1 0 42 9 A6 6 0 1 0 30 9 Z ' +
        'M32 13 L28 22 L31 22 L35 14 Z M40 13 L44 22 L41 22 L37 14 Z',
    stats: { armor: 1 },
});
