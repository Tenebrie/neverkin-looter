import { defineBody, WEAPON_NAMES } from '../defineItem.ts';

/**
 * The bird people: a human's arms and clothes, with wings, a tail and talons. Named after a bird with a woman's voice from
 * Slavic tales, whose song makes people forget.
 */
export const avianBody = defineBody({
    name: 'Sirin',
    radius: 0.5,
    moveSpeed: 7,
    acceleration: 45,
    braking: 80,
    maxHealth: 100,
    dodge: 'dodgeRoll',
    height: 2.3,
    // By class. The men and those in between are still to be made.
    models: {
        dancer: { female: 'birdDancer' },
        hexdealer: { female: 'birdHexdealer' },
        warden: { female: 'birdWarden' },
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
            label: 'Talons',
            takes: 'talons',
            grows: 'talons',
            at: { x: 5.5, y: 7.75 },
            size: { width: 2, height: 2 },
        },
    ],
});
