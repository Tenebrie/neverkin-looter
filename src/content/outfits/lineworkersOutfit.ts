import { defineOutfit } from '../defineOutfit.ts';

/** The people who climb the patched power lines between towns. */
export const lineworkersOutfit = defineOutfit({
    name: 'Lineworker’s',
    look: 'Orange insulated canvas with reflective strips, copper fittings and rubber insulation.',
    stats: { armor: 8, staticResistance: 40, barrier: 20 },
    pieces: {
        lineworkersJacket: {
            name: 'Jacket',
            wornOn: 'torso',
            alt:
                'An insulated orange jacket with reflective strips and a coil of copper wire ' +
                'clipped to one shoulder.',
            wornModel: { name: 'jacket', color: 0xa85a26, trim: 0xb8b8a4 },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        lineworkersGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            alt: 'A pair of thick rubber electrician’s gloves with five fingers, long flared cuffs and leather palm patches.',
            wornModel: { name: 'longGloves', color: 0x2e2c2c, trim: 0xa85a26 },
            picture: { style: 'facetedFantasy', seed: 12, size: 512 },
        },
        lineworkersTrousers: {
            name: 'Trousers',
            wornOn: 'legs',
            alt: 'Canvas trousers with a tool loop and padded knees.',
            wornModel: { name: 'paddedTrousers', color: 0x8a5530, trim: 0x3a3634 },
            picture: { style: 'facetedFantasy', seed: 3, size: 512 },
        },
        lineworkersCableSaddle: {
            name: 'Cable Saddle',
            wornOn: 'back',
            alt: 'A padded saddle pad for a deer’s back, seen from the side as if on an invisible back, with a coil of copper cable strapped on top and tools hanging from loops along its edge.',
            wornModel: { name: 'cableSaddle', color: 0xa85a26, trim: 0xa8653a },
            picture: { style: 'facetedFantasy', seed: 40, size: 512 },
        },
        lineworkersClimbingBoots: {
            name: 'Climbing Boots',
            wornOn: 'feet',
            alt: 'Leather boots with steel climbing spikes strapped to the insides.',
            wornModel: { name: 'climbingBoots', color: 0x4a3626, trim: 0x6a4c34 },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        lineworkersHoofSpikes: {
            name: 'Hoof Spikes',
            wornOn: 'hooves',
            alt: 'Two small hoof covers standing upright side by side, each a short split cap that fits over a deer’s cloven hoof, two rounded toes at the bottom, on a flat steel sole plate set with short spikes for climbing poles.',
            wornModel: { name: 'hoofSpikes', color: 0xa85a26, trim: 0x3a3634 },
            picture: { style: 'facetedFantasy', seed: 58, size: 512 },
        },
    },
});
