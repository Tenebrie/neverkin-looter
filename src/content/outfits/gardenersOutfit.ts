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
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        gardenersGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            alt: 'Soft leather gardening gloves, stained green at the fingertips.',
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        gardenersSkirt: {
            name: 'Skirt',
            wornOn: 'legs',
            alt: 'A long, practical linen skirt, hitched up at one side with twine.',
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        gardenersBaskets: {
            name: 'Baskets',
            wornOn: 'back',
            alt: 'A pair of woven willow baskets on a linen pad, draped over an invisible deer’s back and seen from the side, one hanging on each side, full of seedlings and sprigs of herbs.',
            picture: { style: 'facetedFantasy', seed: 41, size: 512 },
        },
        gardenersClogs: {
            name: 'Clogs',
            wornOn: 'feet',
            alt: 'Wooden clogs with a painted flower, crusted with soil.',
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        gardenersHoofSocks: {
            name: 'Hoof Socks',
            wornOn: 'hooves',
            alt: 'Two knitted woollen socks standing upright side by side, short and narrow, each shaped for a deer’s cloven hoof with two rounded toes and a leather sole.',
            picture: { style: 'facetedFantasy', seed: 52, size: 512 },
        },
    },
});
