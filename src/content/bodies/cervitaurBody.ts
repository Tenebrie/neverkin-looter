import { defineBody } from '../defineItem.ts';

/**
 * A person from the waist up, and a deer below. No legs to wear anything on, but four hooves for two
 * pairs of boots, and a back that can carry a saddle.
 */
export const cervitaurBody = defineBody({
    size: { width: 10, height: 9 },
    // Seen from the side, looking left and a little out of the picture.
    portrait: { at: { x: 2.4, y: 0 }, size: { width: 5.2, height: 7 }, facing: Math.PI - 0.5 },
    slots: [
        {
            name: 'head',
            label: 'Hat',
            takes: 'head',
            at: { x: 0.2, y: 0 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'torso',
            label: 'Chest',
            takes: 'torso',
            at: { x: 0.2, y: 2.25 },
            size: { width: 2, height: 2.5 },
        },
        {
            name: 'waist',
            label: 'Belt',
            takes: 'waist',
            at: { x: 0.2, y: 5 },
            size: { width: 2, height: 1 },
        },
        {
            name: 'hands',
            label: 'Gloves',
            takes: 'hands',
            at: { x: 0.2, y: 6.25 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'mainHand',
            label: 'Main hand',
            takes: 'weapon',
            at: { x: 7.8, y: 0 },
            size: { width: 2, height: 3 },
        },
        {
            name: 'offHand',
            label: 'Off hand',
            takes: 'weapon',
            at: { x: 7.8, y: 3.25 },
            size: { width: 2, height: 3 },
        },
        {
            name: 'back',
            label: 'Back',
            takes: 'back',
            at: { x: 7.8, y: 6.5 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'frontHooves',
            label: 'Front hooves',
            takes: 'hooves',
            at: { x: 2.6, y: 7 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'hindHooves',
            label: 'Hind hooves',
            takes: 'hooves',
            at: { x: 5.2, y: 7 },
            size: { width: 2, height: 2 },
        },
    ],
});
