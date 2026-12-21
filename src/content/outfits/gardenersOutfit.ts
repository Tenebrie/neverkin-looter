import { defineOutfit } from '../defineOutfit.ts';

/** The people who grow food on roofs, in tunnels and in old car parks. */
export const gardenersOutfit = defineOutfit({
    name: 'Gardener’s',
    look: 'Undyed linen, canvas and soft leather in oat and sage green, earth-stained, with seed pockets, twine and wooden buttons.',
    stats: { health: 20, regeneration: 1, natureResistance: 30 },
    pieces: {
        gardenersSmock: {
            name: 'Smock',
            wornOn: 'torso',
            alt: 'A loose linen smock with many seed pockets, a sprig of herbs in one.',
        },
        gardenersGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            alt: 'Soft leather gardening gloves, stained green at the fingertips.',
        },
        gardenersSkirt: {
            name: 'Skirt',
            wornOn: 'legs',
            alt: 'A long, practical linen skirt, hitched up at one side with twine.',
        },
        gardenersClogs: {
            name: 'Clogs',
            wornOn: 'feet',
            alt: 'Wooden clogs with a painted flower, crusted with soil.',
        },
        gardenersHoofSocks: {
            name: 'Hoof Socks',
            wornOn: 'hooves',
            alt: 'A pair of knitted woollen socks, small and narrow, shaped for a deer’s cloven hooves with two toes each, and a leather sole.',
        },
    },
});
