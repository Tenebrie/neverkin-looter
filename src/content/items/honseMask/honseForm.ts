import { BARDING, defineForm } from '../../defineItem.ts';

/** A honse. It walks, it carries what fits on a honse, and it has no other talents. */
export const honse = defineForm({
    name: 'Honse',
    radius: 0.6,
    moveSpeed: 7,
    acceleration: 45,
    braking: 80,
    maxHealth: 140,
    model: { name: 'honse', color: 0x8a5a34, height: 3 },
    skills: [],
    size: { width: 8.5, height: 6 },
    slots: [
        {
            name: 'head',
            label: 'Head',
            takes: 'head',
            silhouette: 'honseMask',
            at: { x: 5.5, y: 0.5 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'back',
            label: BARDING,
            takes: 'back',
            silhouette: 'saddlebags',
            at: { x: 1.5, y: 1 },
            size: { width: 3, height: 2 },
        },
        // As honses stand, with their head to the right.
        {
            name: 'hindHooves',
            label: 'Hooves',
            takes: 'hooves',
            silhouette: 'couriersHoofWraps',
            at: { x: 0.5, y: 3.75 },
            size: { width: 2, height: 2 },
        },
        {
            name: 'frontHooves',
            label: 'Hooves',
            takes: 'hooves',
            silhouette: 'couriersHoofWraps',
            at: { x: 4.5, y: 3.75 },
            size: { width: 2, height: 2 },
        },
    ],
});
