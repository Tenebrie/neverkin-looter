import { defineOutfit } from '../defineOutfit.ts';

/** What was left of the last great parties of the 2070s, worn by people who never stopped going. */
export const galaOutfit = defineOutfit({
    name: 'Gala',
    look:
        'Deep violet and black silk and velvet with fine LED thread that still lights in patches, ' +
        'a little frayed.',
    stats: { spellPower: 10, barrier: 30 },
    pieces: {
        galaGown: {
            name: 'Gown',
            wornOn: 'torso',
            alt: 'A fitted velvet bodice with a silk overlay, LED thread along the neckline.',
            wornModel: { name: 'gown', color: 0x43285c, trim: 0x1f1a28 },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        galaGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            alt: 'Long silk opera gloves, one with a burn mark at the wrist.',
            wornModel: { name: 'operaGloves', color: 0x1f1a28, trim: 0x7a5a9c },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        galaSkirt: {
            name: 'Skirt',
            wornOn: 'legs',
            alt: 'A floor-length silk skirt, cut off at the knee for running, the cut edge frayed.',
            wornModel: { name: 'kneeSkirt', color: 0x3a2350, trim: 0x7a5a9c },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        galaCaparison: {
            name: 'Caparison',
            wornOn: 'back',
            alt: 'A long velvet drape for a deer’s back, seen from the side as if draped over an invisible back, falling in folds down to the knees, with a hem embroidered in glowing thread.',
            wornModel: { name: 'caparison', color: 0x43285c, trim: 0x7a5a9c },
            picture: { style: 'facetedFantasy', seed: 41, size: 512 },
        },
        galaHeels: {
            name: 'Heels',
            wornOn: 'feet',
            alt: 'Satin heels with the heels sawn down to something one can fight in.',
            wornModel: { name: 'heels', color: 0x4d2f68, trim: 0x1f1a28 },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        galaHoofRibbons: {
            name: 'Hoof Ribbons',
            wornOn: 'hooves',
            alt: 'Two velvet ribbon anklets standing upright side by side, each a narrow velvet band tied in a large bow, with tiny LED beads, small enough for a deer’s slender ankles.',
            wornModel: { name: 'hoofRibbons', color: 0x5a3680, trim: 0x7a5a9c },
            picture: { style: 'facetedFantasy', seed: 55, size: 512 },
        },
    },
});
