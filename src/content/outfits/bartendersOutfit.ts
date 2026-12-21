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
        },
        bartendersSleeveGarters: {
            name: 'Sleeve Garters',
            wornOn: 'hands',
            alt:
                'Elastic garters with brass clasps that keep the sleeves out of the drinks, worn ' +
                'over rolled-up white sleeves.',
        },
        bartendersSlacks: {
            name: 'Slacks',
            wornOn: 'legs',
            alt: 'Pressed black trousers, a little shiny at the knees.',
        },
        bartendersWorkShoes: {
            name: 'Work Shoes',
            wornOn: 'feet',
            alt: 'Polished black shoes, resoled with non-slip rubber.',
        },
        bartendersHoofCovers: {
            name: 'Hoof Covers',
            wornOn: 'hooves',
            alt: 'A pair of small felt covers, narrow and shaped for a deer’s cloven hooves with two toes each, with brass buckles, so the wearer doesn’t clatter on the bar floor.',
        },
    },
});
