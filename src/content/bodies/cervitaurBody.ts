import { BARDING, defineBody, WEAPON_NAMES } from '../defineItem.ts';

/**
 * A person from the waist up, and a deer below. No legs to wear anything on, but four hooves for two
 * pairs of boots, and a back that can carry a saddle. The front and hind hooves are
 * one kind of slot, twice, so any hoof piece fits either pair. The hands are by the torso, the back
 * below the off hand, and the hooves in a row at the bottom.
 */
export const cervitaurBody = defineBody({
    name: 'Cervitaur',
    radius: 0.6,
    moveSpeed: 7,
    acceleration: 45,
    braking: 80,
    maxHealth: 140,
    dodge: 'leap',
    height: 3.1,
    // By class and gender. Where one is missing, the female one is shown.
    models: {
        warden: { female: 'dryad', male: 'dryadMan', nonbinary: 'dryadEnby' },
        hexdealer: { female: 'witchDeer', male: 'witchDeerMan', nonbinary: 'witchDeerEnby' },
    },
    size: { width: 8.5, height: 9 },
    slots: [
        {
            name: 'head',
            label: 'Head',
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
            label: 'Waist',
            takes: 'waist',
            silhouette: 'ropeBelt',
            at: { x: 2.25, y: 5.5 },
            size: { width: 3, height: 1 },
        },
        {
            name: 'hands',
            label: 'Hands',
            takes: 'hands',
            silhouette: 'workGloves',
            at: { x: 0, y: 4.75 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'mainHand',
            label: 'Main Hand',
            itemNames: WEAPON_NAMES,
            takes: 'weapon',
            silhouette: 'ashSpear',
            // Both hands alike, as the same weapons go in either.
            at: { x: 0, y: 0.5 },
            size: { width: 2, height: 4 },
        },
        {
            name: 'offHand',
            label: 'Off Hand',
            itemNames: WEAPON_NAMES,
            takes: 'weapon',
            silhouette: 'silverNeedle',
            at: { x: 5.5, y: 0.5 },
            size: { width: 2, height: 4 },
        },
        {
            name: 'back',
            label: BARDING,
            takes: 'back',
            silhouette: 'saddlebags',
            at: { x: 5.5, y: 4.75 },
            size: { width: 3, height: 2 },
        },
        {
            name: 'frontHooves',
            label: 'Hooves',
            takes: 'hooves',
            silhouette: 'couriersHoofWraps',
            at: { x: 2.75, y: 7 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'hindHooves',
            label: 'Hooves',
            takes: 'hooves',
            silhouette: 'couriersHoofWraps',
            at: { x: 6, y: 7 },
            size: { width: 2, height: 2 },
        },
    ],
});
