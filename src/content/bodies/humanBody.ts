import { defineBody } from '../defineItem.ts';

/** Two arms, two legs, and room for a skirt. */
export const humanBody = defineBody({
    size: { width: 10, height: 9 },
    icon:
        'M98 30 A22 22 0 1 0 142 30 A22 22 0 1 0 98 30 Z ' +
        'M110 52 L130 52 L134 60 L158 68 L166 110 L176 150 L164 154 L150 116 L146 92 L146 128 ' +
        'L162 196 Q120 204 78 196 L94 128 L94 92 L90 116 L76 154 L64 150 L74 110 L82 68 L106 60 Z',
    slots: [
        {
            name: 'head',
            label: 'Hat',
            takes: 'head',
            at: { x: 4, y: 0 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'torso',
            label: 'Chest',
            takes: 'torso',
            at: { x: 4, y: 2.2 },
            size: { width: 2, height: 3 },
        },
        {
            name: 'waist',
            label: 'Belt',
            takes: 'waist',
            at: { x: 4, y: 5.4 },
            size: { width: 2, height: 1 },
        },
        {
            name: 'legs',
            label: 'Legs',
            takes: 'legs',
            at: { x: 4, y: 6.6 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'mainHand',
            label: 'Main hand',
            takes: 'weapon',
            at: { x: 0.6, y: 1 },
            size: { width: 2, height: 4 },
        },
        {
            name: 'offHand',
            label: 'Off hand',
            takes: 'weapon',
            at: { x: 7.4, y: 1 },
            size: { width: 2, height: 4 },
        },
        {
            name: 'hands',
            label: 'Gloves',
            takes: 'hands',
            at: { x: 0.6, y: 5.6 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'feet',
            label: 'Feet',
            takes: 'feet',
            at: { x: 7.4, y: 6.6 },
            size: { width: 2, height: 2 },
        },
    ],
});
