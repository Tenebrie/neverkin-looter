import { defineOutfit } from '../defineOutfit.ts';

/** What was left of the last great parties of the 2070s, worn by people who never stopped going. */
export const galaOutfit = defineOutfit({
    name: 'Gala',
    look:
        'Deep violet and black silk and velvet with fine LED thread that still lights in patches, ' +
        'a little frayed.',
    stats: { barrier: 30, spellPower: 12 },
    pieces: {
        galaFascinator: {
            name: 'Fascinator',
            wornOn: 'head',
            alt: 'A fascinator: a small, round, flat hat like a tilted saucer, of gathered violet velvet, with a flower embroidered in glowing lilac thread on its top, and one long violet feather that rises from its edge and curves back over it in a wide arc.',
            wornModel: { name: 'fascinator', color: 0x43285c, trim: 0x7a5a9c },
            picture: { style: 'facetedFantasy', seed: 12, size: 512 },
        },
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
            alt: 'A pair of long, slim opera gloves of shiny violet silk that reach over the elbow, one with a burn mark at the wrist.',
            wornModel: { name: 'operaGloves', color: 0x1f1a28, trim: 0x7a5a9c },
            picture: { style: 'facetedFantasy', seed: 12, size: 512 },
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
            alt: 'A saddle cloth of violet velvet with a small padded saddle on top, its skirts falling in deep, soft folds on both sides like a ball gown, with a wide hem embroidered in glowing thread, and tassels along the front edge.',
            wornModel: { name: 'caparison', color: 0x43285c, trim: 0x7a5a9c },
            picture: { style: 'facetedFantasy', seed: 51, size: 512 },
        },
        galaHeels: {
            name: 'Heels',
            wornOn: 'feet',
            alt: 'A pair of elegant violet satin pumps in profile, both toes pointing to the right edge of the picture, the farther shoe half hidden behind the nearer one, with low, sawn-off block heels that one can fight in.',
            wornModel: { name: 'heels', color: 0x4d2f68, trim: 0x1f1a28 },
            picture: { style: 'facetedFantasy', seed: 62, size: 512 },
        },
        galaHoofRibbons: {
            name: 'Hoof Ribbons',
            wornOn: 'hooves',
            alt: 'Two velvet ribbon anklets standing upright side by side, each a narrow velvet band tied in a large bow, with tiny LED beads, small enough for a deer’s slender ankles.',
            wornModel: { name: 'hoofRibbons', color: 0x5a3680, trim: 0x7a5a9c },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
    },
});
