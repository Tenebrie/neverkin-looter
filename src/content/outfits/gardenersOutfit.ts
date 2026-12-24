import { defineOutfit } from '../defineOutfit.ts';

/** The people who grow food on roofs, in tunnels and in old car parks. */
export const gardenersOutfit = defineOutfit({
    name: 'Gardener’s',
    look: 'Undyed linen, canvas and soft leather in oat and sage green, earth-stained, with seed pockets, twine and wooden buttons.',
    stats: { health: 20, naturalHealthRecovery: 1, natureResistance: 30 },
    pieces: {
        gardenersSmock: {
            name: 'Smock',
            wornOn: 'torso',
            alt: 'A loose linen smock with many seed pockets, a sprig of herbs in one.',
            wornModel: { name: 'smock', color: 0xa09676, trim: 0x6f7d5a },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        gardenersGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            alt: 'Soft leather gardening gloves, stained green at the fingertips.',
            wornModel: { name: 'workGloves', color: 0x86684a, trim: 0x586b40 },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        gardenersSkirt: {
            name: 'Skirt',
            wornOn: 'legs',
            alt: 'A long, practical linen skirt, hitched up at one side with twine.',
            wornModel: { name: 'hitchedSkirt', color: 0x6f7d5a, trim: 0x5e5a42 },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        gardenersBaskets: {
            name: 'Baskets',
            wornOn: 'back',
            alt: 'A pair of woven willow baskets on a linen pad, draped over an invisible deer’s back and seen from the side, one hanging on each side, full of seedlings and sprigs of herbs.',
            wornModel: { name: 'baskets', color: 0x9a7a4c, trim: 0x6f7d5a },
            picture: { style: 'facetedFantasy', seed: 41, size: 512 },
        },
        gardenersClogs: {
            name: 'Clogs',
            wornOn: 'feet',
            alt: 'Wooden clogs with a painted flower, crusted with soil.',
            wornModel: { name: 'clogs', color: 0xa37c4e, trim: 0xa0463a },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        gardenersHoofSocks: {
            name: 'Hoof Socks',
            wornOn: 'hooves',
            alt: 'Two knitted woollen socks standing upright side by side, short and narrow, each shaped for a deer’s cloven hoof with two rounded toes and a leather sole.',
            wornModel: { name: 'hoofSocks', color: 0xa09676, trim: 0x6f7d5a },
            picture: { style: 'facetedFantasy', seed: 52, size: 512 },
        },
    },
});
