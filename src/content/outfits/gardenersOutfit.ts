import { defineOutfit } from '../defineOutfit.ts';

/** The people who grow food on roofs, in tunnels and in old car parks. */
export const gardenersOutfit = defineOutfit({
    name: 'Gardener’s',
    look: 'Undyed linen, canvas and soft leather in oat and sage green, earth-stained, with seed pockets, twine and wooden buttons.',
    stats: { armor: 10, naturalHealthRecovery: 1.4 },
    pieces: {
        gardenersStrawHat: {
            name: 'Straw Hat',
            wornOn: 'head',
            alt: 'A low, wide-brimmed sun hat of woven golden straw, much wider than it is tall, seen from the front and a little above, its round brim level and frayed at one edge, with a sage-green ribbon tied around the crown and one fresh pink flower with two green leaves stuck in the ribbon.',
            wornModel: { name: 'strawHat', color: 0xb89a5c, trim: 0x5f7d4a },
            picture: { style: 'facetedFantasy', seed: 13, size: 512 },
        },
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
            alt: 'A pair of soft leather gardening gloves, stained green at the fingertips.',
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
            alt: 'A pack saddle with a pair of panniers: a curved linen saddle pad with one large, round, brown wicker basket hanging on the near side, woven of willow and wide open at the top, and an identical wicker basket on the far side. Both baskets overflow with green seedlings and sprigs of herbs, and hang from leather straps with wooden buttons.',
            wornModel: { name: 'baskets', color: 0x9a7a4c, trim: 0x6f7d5a },
            picture: { style: 'facetedFantasy', seed: 51, size: 512 },
        },
        gardenersClogs: {
            name: 'Clogs',
            wornOn: 'feet',
            alt: 'A pair of plain carved wooden clogs, each with a painted flower on its toe, crusted with soil.',
            wornModel: { name: 'clogs', color: 0xa37c4e, trim: 0xa0463a },
            picture: { style: 'facetedFantasy', seed: 12, size: 512 },
        },
        gardenersHoofSocks: {
            name: 'Hoof Socks',
            wornOn: 'hooves',
            alt: 'Two knitted woollen socks standing upright side by side, short and narrow, each shaped for a deer’s cloven hoof with two rounded toes and a leather sole.',
            wornModel: { name: 'hoofSocks', color: 0xa09676, trim: 0x6f7d5a },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
    },
});
