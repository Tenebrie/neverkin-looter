import { defineOutfit } from '../defineOutfit.ts';

/** Fast on the broken roads between city-states. */
export const couriersOutfit = defineOutfit({
    name: 'Courier’s',
    look: 'Patched technical fabric in faded teal and black, bright reflective tape, a little mud.',
    stats: { evasion: 12, haste: 12 },
    pieces: {
        couriersCyclingCap: {
            name: 'Cycling Cap',
            wornOn: 'head',
            alt: 'A small, soft, round cotton cycling cap in faded teal, seen from the front and a little from the side, with one black stripe that runs over the top of the crown from the forehead to the neck, a strip of bright yellow-green reflective tape along the middle of the stripe, and a short black peak flipped up against the front.',
            wornModel: { name: 'cyclingCap', color: 0x3f6e6c, trim: 0xb9c45a },
            picture: { style: 'facetedFantasy', seed: 11, size: 512 },
        },
        couriersWindbreaker: {
            name: 'Windbreaker',
            wornOn: 'torso',
            alt: 'A thin, many-times-patched windbreaker with a phone mount on the chest strap.',
            wornModel: { name: 'jacket', color: 0x3f6e6c, trim: 0xb9c45a },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        couriersGripGloves: {
            name: 'Grip Gloves',
            wornOn: 'hands',
            alt: 'A pair of fingerless cycling gloves with padded palms.',
            wornModel: { name: 'fingerlessGloves', color: 0x26282a, trim: 0xb9c45a },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        couriersLeggings: {
            name: 'Leggings',
            wornOn: 'legs',
            alt: 'A pair of patched running leggings with knee guards and a phone strapped to the thigh, both legs straight and full length.',
            wornModel: { name: 'paddedTrousers', color: 0x26302f, trim: 0x4f8481 },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        couriersPanniers: {
            name: 'Panniers',
            wornOn: 'back',
            alt: 'A pack saddle with a pair of delivery bags: a padded strap over the top, a big square bag with reflective tape on each side, and a parcel strapped on top.',
            wornModel: { name: 'panniers', color: 0x3f6e6c, trim: 0xb9c45a },
            picture: { style: 'facetedFantasy', seed: 11, size: 512 },
        },
        couriersRunners: {
            name: 'Runners',
            wornOn: 'feet',
            alt: 'A pair of worn, chunky low running shoes of patched teal and black fabric with black laces up the front, rounded black toe caps, a wide band of silver reflective tape across each side, and thick pale soles glued back on.',
            wornModel: { name: 'runners', color: 0x3f6e6c, trim: 0xb0aa9a },
            picture: { style: 'facetedFantasy', seed: 61, size: 512 },
        },
        couriersHoofWraps: {
            name: 'Hoof Wraps',
            wornOn: 'hooves',
            alt: 'Two small padded hoof wraps standing upright side by side, each a short split cap that fits over a deer’s cloven hoof, two rounded toes at the bottom, wound with reflective tape, for long distances.',
            wornModel: { name: 'hoofWraps', color: 0x3f6e6c, trim: 0xb9c45a },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
    },
});
