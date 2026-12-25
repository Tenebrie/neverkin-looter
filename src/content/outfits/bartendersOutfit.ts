import { defineOutfit } from '../defineOutfit.ts';

/** Smart, and able to handle trouble at closing time. */
export const bartendersOutfit = defineOutfit({
    name: 'Bartender’s',
    look:
        'Dark charcoal and wine-red cloth with brass buttons and fittings, neat and well kept but ' +
        'mended.',
    stats: { attackDamage: 3, spellPower: 6, armor: 4 },
    pieces: {
        bartendersWaistcoat: {
            name: 'Waistcoat',
            wornOn: 'torso',
            alt: 'A brocade waistcoat with a brass bottle opener on a watch chain.',
            wornModel: { name: 'waistcoat', color: 0x5a2430, trim: 0xa8874a },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        bartendersSleeveGarters: {
            name: 'Sleeve Garters',
            wornOn: 'hands',
            alt: 'A pair of loose tubes of white shirt cloth, open at both ends, each gathered in the middle by a wide wine-red elastic band with a brass clasp.',
            wornModel: { name: 'sleeveGarters', color: 0x5a2430, trim: 0xa8874a },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        bartendersSlacks: {
            name: 'Slacks',
            wornOn: 'legs',
            alt: 'A pair of pressed black trousers, both legs straight and full length, a little shiny at the knees.',
            wornModel: { name: 'trousers', color: 0x29282c, trim: 0x36353a },
            picture: { style: 'facetedFantasy', seed: 20, size: 512 },
        },
        bartendersPortableBar: {
            name: 'Portable Bar',
            wornOn: 'back',
            alt: 'A pack saddle made into a small bar: a padded saddle pad with a rack of glass bottles in wire holders on its side, a folding wooden counter below them and a brass rail along the top.',
            wornModel: { name: 'portableBar', color: 0x5a2430, trim: 0xa8874a },
            picture: { style: 'facetedFantasy', seed: 40, size: 512 },
        },
        bartendersWorkShoes: {
            name: 'Work Shoes',
            wornOn: 'feet',
            alt: 'A pair of low, polished black leather lace-up shoes, resoled with thick non-slip rubber.',
            wornModel: { name: 'shoes', color: 0x1e1c1e, trim: 0x4a4440 },
            picture: { style: 'facetedFantasy', seed: 1, size: 512 },
        },
        bartendersHoofCovers: {
            name: 'Hoof Covers',
            wornOn: 'hooves',
            alt: 'Two small felt hoof covers standing upright side by side, each a short split cap that fits over a deer’s cloven hoof, two rounded toes at the bottom and a brass-buckled strap around the top, so the wearer doesn’t clatter on the bar floor.',
            wornModel: { name: 'hoofCovers', color: 0x2c292e, trim: 0x5a2430 },
            picture: { style: 'facetedFantasy', seed: 51, size: 512 },
        },
    },
});
