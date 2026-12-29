import { defineImplicit, defineOutfit } from '../defineOutfit.ts';
import { takeAir } from '../suffocation.ts';
import { dredgersOutfit } from './dredgersOutfit.ts';

/** How far around its wearer the sea reaches, in metres. */
const SEA_RADIUS = 6;

/** Those who go down on the sea side of the Dykewall, to patch what holds the city. */
export const diversOutfit = defineOutfit({
    name: 'Diver’s',
    look: 'Black rubber, grey lead and riveted copper, worn and dull.',
    follows: dredgersOutfit,
    pieces: {
        diversHelmet: {
            name: 'Helmet',
            wornOn: 'head',
            alt: 'A round copper diving helmet with a big round window at the front behind a brass grille and a smaller one at each side, brass bolts around its collar.',
            wornModel: { name: 'divingHelmet', color: 0xa8643a, trim: 0x4f7f74 },
            picture: { style: 'facetedFantasy', seed: 5, size: 512 },
            implicit: defineImplicit({
                pieces: 4,
                // Health that each of them loses every second. So little that it only counts in a crowd.
                ...{ value: 5, isFlat: true },
                describe: (health) =>
                    `You are [[Underwater]]\nFill the [[Suffocation Buildup]] of enemies within ${SEA_RADIUS} m, which then lose ${health} health every second`,
                vfx: { look: 'underwater' },
                react: {
                    pulse: (ctx, step) => takeAir(ctx, SEA_RADIUS, step, ctx.value),
                },
            }),
        },
        diversSuit: {
            name: 'Suit',
            wornOn: 'torso',
            alt: 'A heavy, baggy canvas diving jacket that ends at the hips, with thick sleeves and a wide, bolted copper collar ring around the neck. No legs.',
            wornModel: { name: 'divingSuit', color: 0x9a8a68, trim: 0xa8643a },
            picture: { style: 'facetedFantasy', seed: 5, size: 512 },
        },
        diversWeightBelt: {
            name: 'Weight Belt',
            wornOn: 'waist',
            alt: 'A wide black rubber belt closed into a ring and seen straight from the front, with a row of thick grey lead blocks strapped onto it and a brass buckle.',
            wornModel: { name: 'weightBelt', color: 0x2a2724, trim: 0x6d7278 },
            picture: { style: 'facetedFantasy', seed: 7, size: 512 },
        },
        diversGauntlets: {
            name: 'Gauntlets',
            wornOn: 'hands',
            alt: 'A pair of thick black rubber gloves with five fingers each, and wide copper cuff rings with bolts.',
            wornModel: { name: 'divingGloves', color: 0x2f2b28, trim: 0xa8643a },
            picture: { style: 'facetedFantasy', seed: 5, size: 512 },
        },
        diversLeggings: {
            name: 'Leggings',
            wornOn: 'legs',
            alt: 'A pair of heavy, baggy canvas diving trousers, both legs straight and full length, with black rubber patches at the knees and laces up the calves.',
            wornModel: { name: 'waders', color: 0x9a8a68, trim: 0x2f2b28 },
            picture: { style: 'facetedFantasy', seed: 6, size: 512 },
        },
        diversAirTanks: {
            name: 'Air Tanks',
            wornOn: 'back',
            alt: 'A black rubber saddle pad that carries a long, round copper air tank along each side, with brass valves and a ribbed black hose that arches between them.',
            wornModel: { name: 'tankSaddle', color: 0x2f2b28, trim: 0xa8643a },
            picture: { style: 'facetedFantasy', seed: 5, size: 512 },
        },
        diversLeadBoots: {
            name: 'Lead Boots',
            wornOn: 'feet',
            alt: 'A pair of tall, plain black rubber boots with round copper toe caps and very thick, flat grey soles.',
            wornModel: { name: 'leadBoots', color: 0x2f2b28, trim: 0xa8643a },
            picture: { style: 'facetedFantasy', seed: 33, size: 512 },
        },
        diversLeadHoofShoes: {
            name: 'Lead Hoof Shoes',
            wornOn: 'hooves',
            alt: 'Two short, thick black rubber boots made for a deer’s cloven hooves, each with a copper ring around the top and a heavy, wide, round grey lead plate for a sole.',
            wornModel: { name: 'hoofGuards', color: 0x2f2b28, trim: 0x54585e },
            picture: { style: 'facetedFantasy', seed: 6, size: 512 },
        },
    },
});
