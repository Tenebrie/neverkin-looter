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
    stats: { armor: 20, health: 25 },
    pieces: {
        dredgersSouwester: {
            name: 'Sou’wester',
            wornOn: 'head',
            alt: 'A low, wide oilskin rain hat in muddy yellow, much wider than it is tall, seen from the front and a little above, with a round crown of stitched panels, a grey-green rubber band with steel rivets around it and one broad, sloping brim all the way around, turned up at the front and longest at the back, dried mud along its edge.',
            wornModel: { name: 'souwester', color: 0x94803a, trim: 0x59604c },
            picture: { style: 'facetedFantasy', seed: 12, size: 512 },
        },
        dredgersOilskin: {
            name: 'Oilskin',
            wornOn: 'torso',
            alt: 'A heavy oilskin smock with a hood down and a steel-buckled harness.',
            wornModel: { name: 'smock', color: 0x94803a, trim: 0x59604c },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        dredgersGauntlets: {
            name: 'Gauntlets',
            wornOn: 'hands',
            alt: 'A pair of long, thick rubber gloves with five fingers each, the cuffs reaching up to the elbow, the fingers worn smooth.',
            wornModel: { name: 'longGloves', color: 0x59604c, trim: 0x3c4034 },
            picture: { style: 'facetedFantasy', seed: 3, size: 512 },
        },
        dredgersWaders: {
            name: 'Waders',
            wornOn: 'legs',
            alt: 'Chest-high rubber waders held up by braces, patched at the knees.',
            wornModel: { name: 'waders', color: 0x59604c, trim: 0x94803a },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
        dredgersBarding: {
            name: 'Barding',
            wornOn: 'back',
            alt: 'A heavy rubber cover for a pack animal’s back, hanging down long on both sides in thick overlapping flaps, with steel rivets along its edges and a wide buckled strap across the front.',
            wornModel: { name: 'barding', color: 0x59604c, trim: 0x94803a },
            picture: { style: 'facetedFantasy', seed: 11, size: 512 },
        },
        dredgersBoots: {
            name: 'Boots',
            wornOn: 'feet',
            alt: 'A pair of steel-toed rubber boots with deep treads full of mud.',
            wornModel: { name: 'rubberBoots', color: 0x4a4f3f, trim: 0x85868a },
            picture: { style: 'facetedFantasy', seed: 13, size: 512 },
        },
        dredgersHoofGuards: {
            name: 'Hoof Guards',
            wornOn: 'hooves',
            alt: 'Two wide, flat round steel plates, like small snowshoes, each with a short rubber sleeve rising from its centre for a deer’s hoof, to keep the wearer from sinking.',
            wornModel: { name: 'hoofGuards', color: 0x59604c, trim: 0x85868a },
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
    },
});
