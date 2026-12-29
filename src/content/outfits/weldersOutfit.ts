import { defineImplicit, defineOutfit } from '../defineOutfit.ts';
import { lineworkersOutfit } from './lineworkersOutfit.ts';

/**
 * What gloves and boots give at level 8, and each pair of hooves half of. With all of the outfit on, that is 24, with which bare hands deal about
 * as much as a good weapon of level 8 does, and never as much as the best, see `npm run numbers -- --unarmed`.
 */
const FISTS = 12;

/** Attack damage for whoever fights without a weapon, which adds up over the pieces. */
const giveFists = (attackDamage: number) =>
    defineImplicit({
        pieces: 3,
        ...{ value: attackDamage, isFlat: true },
        when: {
            text: '{stat} while [[unarmed]]',
            holds: ({ isUnarmed }) => isUnarmed,
            stats: (value) => ({ attackDamage: value }),
        },
    });

/** Those who hold the Dykewall together, one glowing seam after another. */
export const weldersOutfit = defineOutfit({
    name: 'Welder’s',
    look: 'Dark, heavy leather in charcoal and brown, scorched by heat, with blued steel, big buckles and an amber glow.',
    follows: lineworkersOutfit,
    pieces: {
        weldersMask: {
            name: 'Mask',
            wornOn: 'head',
            wornModel: { name: 'weldingMask', color: 0x3b4045, trim: 0x4a2f20 },
            alt: 'A welder’s helmet made to be worn on a head: a rounded face shield of dark blued steel that narrows to a chin at the bottom, with one wide, low window at the height of the eyes that glows bright amber, rivets along its edges, a round hinge at each temple and a brown leather hood behind it.',
            picture: { style: 'facetedFantasy', seed: { pc: 8 }, size: 512 },
        },
        weldersApron: {
            name: 'Apron Coat',
            wornOn: 'torso',
            wornModel: { name: 'apronCoat', color: 0x2b2a2e, trim: 0x5e3a24 },
            alt: 'A dark charcoal leather coat that ends at the hips, with a high collar, a heavy brown leather apron buckled over its chest with two steel rings, and small scorched holes with glowing orange edges along its hem. No legs.',
            picture: { style: 'facetedFantasy', seed: { pc: 3 }, size: 512 },
        },
        weldersToolBelt: {
            name: 'Tool Belt',
            wornOn: 'waist',
            wornModel: { name: 'weightBelt', color: 0x5e3a24, trim: 0x7a7e86 },
            alt: 'A wide, flat brown leather belt closed into a ring and seen straight from the front, with a big square steel buckle in the middle, and a row of three short steel tools held flat against each side by leather loops.',
            picture: { style: 'facetedFantasy', seed: { pc: 6 }, size: 512 },
        },
        weldersGauntlets: {
            name: 'Gauntlets',
            wornOn: 'hands',
            wornModel: { name: 'weldingGauntlets', color: 0x6a4228, trim: 0x241d1a },
            alt: 'A pair of long, thick brown leather welding gloves with five fingers each and wide stiff cuffs, the fingertips blackened by soot and a few orange sparks on them.',
            picture: { style: 'facetedFantasy', seed: { pc: 1 }, size: 512 },
            implicit: giveFists(FISTS),
        },
        weldersChaps: {
            name: 'Chaps',
            wornOn: 'legs',
            wornModel: { name: 'paddedTrousers', color: 0x2b2a2e, trim: 0x5e3a24 },
            alt: 'A pair of dark charcoal leather trousers, both legs straight and full length, with thick brown leather panels buckled over the front of each leg and scorched hems.',
            picture: { style: 'facetedFantasy', seed: { pc: 3 }, size: 512 },
        },
        weldersForgeSaddle: {
            name: 'Forge Saddle',
            wornOn: 'back',
            wornModel: { name: 'tankSaddle', color: 0x2b2a2e, trim: 0xb8621e },
            alt: 'A dark leather saddle pad with two tall, slim steel gas bottles strapped along its side, one amber and one grey, with brass valves, a coiled black hose and a small brass torch with a blue flame.',
            picture: { style: 'facetedFantasy', seed: { pc: 1 }, size: 512 },
        },
        weldersBoots: {
            name: 'Boots',
            wornOn: 'feet',
            wornModel: { name: 'leadBoots', color: 0x3a2820, trim: 0x5a5078 },
            alt: 'A pair of heavy, tall dark brown leather boots with large toe caps of steel that heat has turned blue and purple, and thick black soles.',
            picture: { style: 'facetedFantasy', seed: { pc: 2 }, size: 512 },
            implicit: giveFists(FISTS),
        },
        weldersHoofCaps: {
            name: 'Hoof Caps',
            wornOn: 'hooves',
            wornModel: { name: 'hoofGuards', color: 0x3a2820, trim: 0x5a5078 },
            alt: 'Two short dark leather boots made for a deer’s cloven hooves, standing upright side by side, each with a riveted steel cap over its two toes that heat has turned blue and purple, and a buckle around the top.',
            picture: { style: 'facetedFantasy', seed: { pc: 2 }, size: 512 },
            implicit: giveFists(FISTS / 2),
        },
    },
});
