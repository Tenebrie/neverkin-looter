import { defineImplicit, defineOutfit } from '../defineOutfit.ts';
import { gardenersOutfit } from './gardenersOutfit.ts';

/** How far the bees are seen around whom they sting. */
const STING_RADIUS = 0.8;

/** They keep the last bees of the city on its roofs, and know when to hold still. */
export const beekeepersOutfit = defineOutfit({
    name: 'Beekeeper’s',
    look: 'Cream-coloured quilted canvas, honey-gold patches with a honeycomb pattern, straw, brass and brown leather.',
    follows: gardenersOutfit,
    pieces: {
        beekeepersVeil: {
            name: 'Veil',
            wornOn: 'head',
            wornModel: { name: 'veiledHat', color: 0xc79a45, trim: 0x33231a },
            alt: 'A very wide, round golden straw hat with a dark brown ribbon, seen from the front and a little above. A thin black net hangs down from the edge of its brim all around like a short curtain and ends in loose folds. The hat is hollow and nothing is under it. One bee sits on the brim.',
            look: 'Golden straw, dark brown ribbon and thin black net.',
            // Honey, for its bees.
            theme: { hot: 0xfff0b0, main: 0xffb81f, deep: 0x5a3608 },
            picture: { style: 'facetedFantasy', seed: { pc: 9 }, size: 512 },
            implicit: defineImplicit({
                pieces: 3,
                // In plain hits, so that it keeps up with whoever wears it, as poison goes by how hard they hit.
                ...{ value: 4, isFlat: false },
                describe: (hits) =>
                    `Leave the [[Toxin]] of ${hits} of your hits on whoever hits you`,
                react: {
                    hitTaken(ctx, { by }) {
                        if (!by) return;
                        ctx.afflict(by, { nature: ctx.value * ctx.plainHit('nature') });
                        ctx.show(by.position, STING_RADIUS, 'nature', 'pop');
                    },
                },
            }),
        },
        beekeepersCoat: {
            name: 'Coat',
            wornOn: 'torso',
            wornModel: { name: 'quiltedCoat', color: 0xc4b590, trim: 0xb8842a },
            alt: 'A loose cream canvas coat that ends at the hips, with a high collar, wide sleeves, a slanted closing and large honey-gold patches with a honeycomb pattern sewn onto one shoulder and the hem. No legs.',
            picture: { style: 'facetedFantasy', seed: { pc: 2 }, size: 512 },
        },
        beekeepersSmokerBelt: {
            name: 'Smoker Belt',
            wornOn: 'waist',
            wornModel: { name: 'flaskBelt', color: 0x4a3022, trim: 0xb8842a },
            alt: 'A wide, flat brown leather belt closed into a ring and seen straight from the front, with a round brass buckle in the shape of a honeycomb cell in the middle, a small flat leather pouch on one side and a short round brass tin on the other.',
            look: 'Dark brown leather and polished brass.',
            picture: { style: 'facetedFantasy', seed: { pc: 11 }, size: 512 },
        },
        beekeepersGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            wornModel: { name: 'longGloves', color: 0xc4b590, trim: 0xb8842a },
            alt: 'A pair of long cream canvas gloves with five fingers each, wide flared cuffs tied with brown cord, and honey-gold fingertips.',
            picture: { style: 'facetedFantasy', seed: { pc: 1 }, size: 512 },
        },
        beekeepersBreeches: {
            name: 'Breeches',
            wornOn: 'legs',
            wornModel: { name: 'jodhpurs', color: 0xb8a985, trim: 0x5a3a24 },
            alt: 'A pair of loose cream canvas trousers, both legs full length, gathered into brown leather gaiters below the knees, with one honey-gold honeycomb patch on a thigh.',
            picture: { style: 'facetedFantasy', seed: { pc: 3 }, size: 512 },
        },
        beekeepersHiveSaddle: {
            name: 'Hive Saddle',
            wornOn: 'back',
            wornModel: { name: 'hiveSaddle', color: 0xc4b590, trim: 0xb8842a },
            alt: 'A quilted cream saddle pad that carries a small wooden beehive on its side, a box with two drawers and a little sloping roof, honey dripping from it, with a few bees around it.',
            picture: { style: 'facetedFantasy', seed: { pc: 3 }, size: 512 },
        },
        beekeepersBoots: {
            name: 'Boots',
            wornOn: 'feet',
            wornModel: { name: 'softBoots', color: 0x5a3a24, trim: 0xc4b590 },
            alt: 'A pair of plain, tall brown leather boots with cream canvas cuffs folded over at the top and tied with cord, and round toes.',
            picture: { style: 'facetedFantasy', seed: { pc: 4 }, size: 512 },
        },
        beekeepersHoofSpats: {
            name: 'Hoof Spats',
            wornOn: 'hooves',
            wornModel: { name: 'hoofCovers', color: 0xc4b590, trim: 0xb8842a },
            alt: 'Two cream canvas spats standing upright side by side, small enough for a deer’s slender ankles, each buttoned at the side with brass, with a honey-gold rim and a brown leather sole for a cloven hoof with two rounded toes.',
            picture: { style: 'facetedFantasy', seed: { pc: 2 }, size: 512 },
        },
    },
});
