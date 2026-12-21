import { defineOutfit } from '../defineOutfit.ts';

/** Fast on the broken roads between city-states. */
export const couriersOutfit = defineOutfit({
    name: 'Courier’s',
    look: 'Patched technical fabric in faded teal and black, bright reflective tape, a little mud.',
    stats: { haste: 0.12, health: 10 },
    pieces: {
        couriersWindbreaker: {
            name: 'Windbreaker',
            wornOn: 'torso',
            alt: 'A thin, many-times-patched windbreaker with a phone mount on the chest strap.',
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        couriersGripGloves: {
            name: 'Grip Gloves',
            wornOn: 'hands',
            alt: 'Fingerless cycling gloves with padded palms.',
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        couriersLeggings: {
            name: 'Leggings',
            wornOn: 'legs',
            alt: 'Patched running leggings with knee guards and a phone strapped to the thigh.',
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        couriersPanniers: {
            name: 'Panniers',
            wornOn: 'back',
            alt: 'A pair of delivery bags draped over an invisible deer’s back, seen from the side: a padded strap across the top, a bag hanging on each side with reflective tape, and a parcel strapped on top.',
            picture: { style: 'facetedFantasy', seed: 42, size: 512 },
        },
        couriersRunners: {
            name: 'Runners',
            wornOn: 'feet',
            alt: 'Worn running shoes, their soles glued back on.',
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        couriersHoofWraps: {
            name: 'Hoof Wraps',
            wornOn: 'hooves',
            alt: 'Two small padded hoof wraps standing upright side by side, each a short split cap that fits over a deer’s cloven hoof, two rounded toes at the bottom, wound with reflective tape, for long distances.',
            picture: { style: 'facetedFantasy', seed: 50, size: 512 },
        },
    },
});
