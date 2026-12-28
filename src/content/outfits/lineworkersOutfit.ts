import { defineOutfit } from '../defineOutfit.ts';

/** The people who climb the patched power lines between towns. */
export const lineworkersOutfit = defineOutfit({
    name: 'Lineworker’s',
    look: 'Orange insulated canvas with reflective strips, copper fittings and rubber insulation.',
    stats: { barrier: 32, staticResistance: 60 },
    pieces: {
        lineworkersHardHat: {
            name: 'Hard Hat',
            wornOn: 'head',
            alt: 'A scuffed orange hard hat with three ridges along the top, a short brim, a pale reflective strip all around and a small round lamp strapped to the front, glowing warm yellow.',
            wornModel: { name: 'hardHat', color: 0xa85a26, trim: 0xb8b8a4 },
            picture: { style: 'facetedFantasy', seed: 4, size: 512 },
        },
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
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        lineworkersTrousers: {
            name: 'Trousers',
            wornOn: 'legs',
            alt: 'Canvas trousers with a tool loop and padded knees.',
            wornModel: { name: 'paddedTrousers', color: 0x8a5530, trim: 0x3a3634 },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        lineworkersCableSaddle: {
            name: 'Cable Saddle',
            wornOn: 'back',
            alt: 'A pack saddle for work on power lines: a padded saddle pad with a big coil of copper cable strapped to its side, and hand tools hanging from loops along its edge.',
            wornModel: { name: 'cableSaddle', color: 0xa85a26, trim: 0xa8653a },
            picture: { style: 'facetedFantasy', seed: 11, size: 512 },
        },
        lineworkersClimbingBoots: {
            name: 'Climbing Boots',
            wornOn: 'feet',
            alt: 'A pair of leather boots with steel climbing spikes strapped to the insides.',
            wornModel: { name: 'climbingBoots', color: 0x4a3626, trim: 0x6a4c34 },
            picture: { style: 'facetedFantasy', seed: 11, size: 512 },
        },
        lineworkersHoofSpikes: {
            name: 'Hoof Spikes',
            wornOn: 'hooves',
            alt: 'Two small hoof covers standing upright side by side, each a short split cap that fits over a deer’s cloven hoof, two rounded toes at the bottom, on a flat steel sole plate set with short spikes for climbing poles.',
            wornModel: { name: 'hoofSpikes', color: 0xa85a26, trim: 0x3a3634 },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
    },
});
