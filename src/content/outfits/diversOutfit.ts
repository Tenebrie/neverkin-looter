import { defineOutfit } from '../defineOutfit.ts';
import { dredgersOutfit } from './dredgersOutfit.ts';

/** Those who go down on the sea side of the Dykewall, to patch what holds the city. */
export const diversOutfit = defineOutfit({
    name: 'Diver’s',
    look: 'Thick sand-coloured canvas and black rubber with riveted copper and brass, green with age at the edges.',
    follows: dredgersOutfit,
    pieces: {
        diversHelmet: {
            name: 'Helmet',
            wornOn: 'head',
            alt: 'A round copper diving helmet with a big round window at the front behind a brass grille and a smaller one at each side, brass bolts around its collar, green with age in the seams.',
            wornModel: { name: 'divingHelmet', color: 0xa8643a, trim: 0x4f7f74 },
        },
        diversSuit: {
            name: 'Suit',
            wornOn: 'torso',
            alt: 'The top of a heavy canvas diving suit with thick sleeves and a wide, bolted copper collar ring around the neck.',
            wornModel: { name: 'divingSuit', color: 0x9a8a68, trim: 0xa8643a },
        },
        diversWeightBelt: {
            name: 'Weight Belt',
            wornOn: 'waist',
            alt: 'A wide black rubber belt closed into a ring and seen straight from the front, with a row of thick grey lead blocks strapped onto it and a brass buckle.',
            wornModel: { name: 'weightBelt', color: 0x2a2724, trim: 0x6d7278 },
        },
        diversGauntlets: {
            name: 'Gauntlets',
            wornOn: 'hands',
            alt: 'A pair of thick black rubber gloves with five fingers each, and wide copper cuff rings with bolts.',
            wornModel: { name: 'divingGloves', color: 0x2f2b28, trim: 0xa8643a },
        },
        diversLeggings: {
            name: 'Leggings',
            wornOn: 'legs',
            alt: 'A pair of heavy, baggy canvas diving trousers, both legs straight and full length, with black rubber patches at the knees and laces up the calves.',
            wornModel: { name: 'waders', color: 0x9a8a68, trim: 0x2f2b28 },
        },
        diversAirTanks: {
            name: 'Air Tanks',
            wornOn: 'back',
            alt: 'A black rubber saddle pad that carries a long, round copper air tank along each side, with brass valves and a ribbed black hose that arches between them.',
            wornModel: { name: 'tankSaddle', color: 0x2f2b28, trim: 0xa8643a },
        },
        diversLeadBoots: {
            name: 'Lead Boots',
            wornOn: 'feet',
            alt: 'A pair of very heavy diving boots of black leather, with thick grey lead soles, copper toe caps and brass buckles.',
            wornModel: { name: 'leadBoots', color: 0x2f2b28, trim: 0xa8643a },
        },
        diversLeadHoofShoes: {
            name: 'Lead Hoof Shoes',
            wornOn: 'hooves',
            alt: 'Two heavy round lead plates, each with a short black rubber sleeve with a copper ring rising from its centre for a deer’s hoof.',
            wornModel: { name: 'hoofGuards', color: 0x2f2b28, trim: 0x54585e },
        },
    },
});
