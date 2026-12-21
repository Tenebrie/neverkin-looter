import { defineBody } from '../defineItem.ts';

/** Two arms and two legs, with room for a skirt. */
export const humanBody = defineBody({
    size: { width: 10, height: 9 },
    // Facing out of the picture.
    portrait: { at: { x: 2.4, y: 0 }, size: { width: 5.2, height: 7 }, facing: Math.PI / 2 },
    slots: [
        {
            name: 'head',
            label: 'Hat',
            takes: 'head',
            silhouette: 'pointedHat',
            at: { x: 0.2, y: 0 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'torso',
            label: 'Chest',
            takes: 'torso',
            silhouette: 'firefightersCoat',
            at: { x: 0.2, y: 2.25 },
            size: { width: 2, height: 2.5 },
        },
        {
            name: 'waist',
            label: 'Belt',
            takes: 'waist',
            silhouette: 'ropeBelt',
            // Taller than a cell, so that a belt is as large as what is worn next to it.
            at: { x: 0.2, y: 5 },
            size: { width: 2, height: 1.5 },
        },
        {
            name: 'legs',
            label: 'Legs',
            takes: 'legs',
            silhouette: 'patchworkSkirt',
            at: { x: 0.2, y: 6.75 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'mainHand',
            label: 'Main hand',
            takes: 'weapon',
            silhouette: 'ashSpear',
            at: { x: 7.8, y: 0 },
            size: { width: 2, height: 3 },
        },
        {
            name: 'offHand',
            label: 'Off hand',
            takes: 'weapon',
            silhouette: 'tarotDeck',
            at: { x: 7.8, y: 3.25 },
            size: { width: 2, height: 3 },
        },
        {
            name: 'hands',
            label: 'Gloves',
            takes: 'hands',
            silhouette: 'workGloves',
            at: { x: 7.8, y: 6.5 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'feet',
            label: 'Feet',
            takes: 'feet',
            silhouette: 'softBoots',
            at: { x: 4, y: 7 },
            size: { width: 2, height: 2 },
        },
    ],
});
