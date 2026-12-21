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
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        galaGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            alt: 'Long silk opera gloves, one with a burn mark at the wrist.',
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        galaSkirt: {
            name: 'Skirt',
            wornOn: 'legs',
            alt: 'A floor-length silk skirt, cut off at the knee for running, the cut edge frayed.',
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        galaCaparison: {
            name: 'Caparison',
            wornOn: 'back',
            alt: 'A long velvet drape for a deer’s back, seen from the side as if draped over an invisible back, falling in folds down to the knees, with a hem embroidered in glowing thread.',
            picture: { style: 'facetedFantasy', seed: 41, size: 512 },
        },
        galaHeels: {
            name: 'Heels',
            wornOn: 'feet',
            alt: 'Satin heels with the heels sawn down to something one can fight in.',
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        galaHoofRibbons: {
            name: 'Hoof Ribbons',
            wornOn: 'hooves',
            alt: 'A pair of velvet ribbon anklets tied in bows, with tiny LED beads, small enough for a deer’s slender ankles.',
            picture: { style: 'facetedFantasy', seed: 40, size: 512 },
        },
    },
});
