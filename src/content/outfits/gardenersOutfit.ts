import { defineOutfit } from '../defineOutfit.ts';

/** The people who grow food on roofs, in tunnels and in old car parks. */
export const gardenersOutfit = defineOutfit({
    name: 'Gardener’s',
    look: 'Undyed linen and straw, earth-stained, with seed pockets and twine.',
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
            alt: 'Knitted woollen socks for hooves, with a leather sole.',
        },
    },
});
