import { defineOutfit } from '../defineOutfit.ts';

/**
 * The workers who keep Veridian, built on the drained floor of Dogger Bank, from sinking into the
 * mud that seeps under the Dykewall.
 */
export const dredgersOutfit = defineOutfit({
    name: 'Dredger’s',
    look:
        'Thick oilskin and heavy rubber in muddy yellow and grey-green, with steel rivets, caked ' +
        'with dried mud.',
    stats: { armor: 16, health: 15 },
    pieces: {
        dredgersOilskin: {
            name: 'Oilskin',
            wornOn: 'torso',
            alt: 'A heavy oilskin smock with a hood down and a steel-buckled harness.',
            wornModel: { name: 'smock', color: 0x94803a, trim: 0x59604c },
            picture: { style: 'facetedFantasy', seed: 21, size: 512 },
        },
        dredgersGauntlets: {
            name: 'Gauntlets',
            wornOn: 'hands',
            alt: 'A pair of long, thick rubber gloves with five fingers each, the cuffs reaching up to the elbow, the fingers worn smooth.',
            wornModel: { name: 'longGloves', color: 0x59604c, trim: 0x3c4034 },
            picture: { style: 'facetedFantasy', seed: 20, size: 512 },
        },
        dredgersWaders: {
            name: 'Waders',
            wornOn: 'legs',
            alt: 'Chest-high rubber waders held up by braces, patched at the knees.',
            wornModel: { name: 'waders', color: 0x59604c, trim: 0x94803a },
            picture: { style: 'facetedFantasy', seed: 20, size: 512 },
        },
        dredgersBarding: {
            name: 'Barding',
            wornOn: 'back',
            alt: 'A heavy rubber cover for a deer’s back and hindquarters, seen from the side as if draped over an invisible back, hanging down in thick flaps with steel rivets along its edges.',
            wornModel: { name: 'barding', color: 0x59604c, trim: 0x94803a },
            picture: { style: 'facetedFantasy', seed: 40, size: 512 },
        },
        dredgersBoots: {
            name: 'Boots',
            wornOn: 'feet',
            alt: 'Steel-toed rubber boots with deep treads full of mud.',
            wornModel: { name: 'rubberBoots', color: 0x4a4f3f, trim: 0x85868a },
            picture: { style: 'facetedFantasy', seed: 21, size: 512 },
        },
        dredgersHoofGuards: {
            name: 'Hoof Guards',
            wornOn: 'hooves',
            alt:
                'Two wide, flat round steel plates side by side, each much wider than a deer’s hoof, like ' +
                'a small snowshoe, with a short rubber sleeve rising from its centre, to keep the wearer from sinking.',
            wornModel: { name: 'hoofGuards', color: 0x59604c, trim: 0x85868a },
            picture: { style: 'facetedFantasy', seed: 52, size: 512 },
        },
    },
});
