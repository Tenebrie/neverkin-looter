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
        },
        lineworkersGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            alt: 'Thick rubber-and-leather insulating gloves with high cuffs.',
        },
        lineworkersTrousers: {
            name: 'Trousers',
            wornOn: 'legs',
            alt: 'Canvas trousers with a tool loop and padded knees.',
        },
        lineworkersClimbingBoots: {
            name: 'Climbing Boots',
            wornOn: 'feet',
            alt: 'Leather boots with steel climbing spikes strapped to the insides.',
        },
        lineworkersHoofSpikes: {
            name: 'Hoof Spikes',
            wornOn: 'hooves',
            alt: 'Steel climbing spikes on leather straps, made for hooves.',
        },
    },
});
