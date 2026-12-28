import { defineBody, WEAPON_NAMES } from '../defineItem.ts';

/**
 * Two arms and two legs, with room for a skirt. A paper doll: what is worn down the middle, the
 * hands to the sides, and gloves and feet below them.
 */
export const humanBody = defineBody({
    name: 'Human',
    radius: 0.5,
    moveSpeed: 7,
    acceleration: 45,
    braking: 80,
    maxHealth: 100,
    dodge: 'dodgeRoll',
    height: 2,
    // By class and gender. Where one is missing, the female one is shown.
    models: {
        hexdealer: { female: 'witch', male: 'witchMan', nonbinary: 'witchEnby' },
        dancer: { female: 'dancer', male: 'dancerMan', nonbinary: 'dancerEnby' },
        // Those of the Hexdealer without the cards, until they have a look of their own.
        warden: {
            female: 'humanWarden',
            male: 'humanWardenMan',
            nonbinary: 'humanWardenEnby',
        },
    },
    size: { width: 7.5, height: 9.75 },
    slots: [
        {
            name: 'head',
            label: 'Hat',
            takes: 'head',
            silhouette: 'pointedHat',
            at: { x: 2.75, y: 0 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'torso',
            label: 'Chest',
            takes: 'torso',
            silhouette: 'firefightersCoat',
            at: { x: 2.75, y: 2.25 },
            size: { width: 2, height: 3 },
        },
        {
            name: 'waist',
            label: 'Belt',
            takes: 'waist',
            silhouette: 'ropeBelt',
            at: { x: 2.25, y: 5.5 },
            size: { width: 3, height: 1 },
        },
        {
            name: 'legs',
            label: 'Legs',
            takes: 'legs',
            silhouette: 'patchworkSkirt',
            at: { x: 2.75, y: 6.75 },
            size: { width: 2, height: 3 },
        },
        {
            name: 'mainHand',
            label: 'Main Hand',
            itemNames: WEAPON_NAMES,
            takes: 'weapon',
            silhouette: 'ashSpear',
            // Both hands alike, as the same weapons go in either.
            at: { x: 0, y: 2.75 },
            size: { width: 2, height: 4 },
        },
        {
            name: 'offHand',
            label: 'Off Hand',
            itemNames: WEAPON_NAMES,
            takes: 'weapon',
            silhouette: 'silverNeedle',
            at: { x: 5.5, y: 2.75 },
            size: { width: 2, height: 4 },
        },
        {
            name: 'hands',
            label: 'Gloves',
            takes: 'hands',
            silhouette: 'workGloves',
            at: { x: 0, y: 7.75 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'feet',
            label: 'Boots',
            takes: 'feet',
            silhouette: 'softBoots',
            at: { x: 5.5, y: 7.75 },
            size: { width: 2, height: 2 },
        },
    ],
});
