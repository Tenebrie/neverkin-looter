import { defineOutfit } from '../defineOutfit.ts';

/**
 * The workers who keep Veridian, built on the drained floor of Dogger Bank, from sinking into the
 * mud that seeps under the Dykewall.
 */
export const dredgersOutfit = defineOutfit({
    name: 'Dredger’s',
    look:
        'Thick oilskin and rubber in muddy yellow and grey-green, heavy straps and steel buckles, ' +
        'caked with dried mud.',
    stats: { armor: 16, health: 15 },
    pieces: {
        dredgersOilskin: {
            name: 'Oilskin',
            wornOn: 'torso',
            alt: 'A heavy oilskin smock with a hood down and a steel-buckled harness.',
        },
        dredgersGauntlets: {
            name: 'Gauntlets',
            wornOn: 'hands',
            alt: 'Thick rubber gloves up to the elbow, the fingers worn smooth.',
        },
        dredgersWaders: {
            name: 'Waders',
            wornOn: 'legs',
            alt: 'Chest-high rubber waders held up by braces, patched at the knees.',
        },
        dredgersBoots: {
            name: 'Boots',
            wornOn: 'feet',
            alt: 'Steel-toed rubber boots with deep treads full of mud.',
        },
        dredgersHoofGuards: {
            name: 'Hoof Guards',
            wornOn: 'hooves',
            alt:
                'A pair of rubber sleeves, small and narrow, shaped for a deer’s cloven hooves with ' +
                'two toes each, with wide steel soles that keep the wearer from sinking.',
        },
    },
});
