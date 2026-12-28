import { defineOutfit } from '../defineOutfit.ts';
import { gardenersOutfit } from './gardenersOutfit.ts';

/** They keep the last bees of the city on its roofs, and know when to hold still. */
export const beekeepersOutfit = defineOutfit({
    name: 'Beekeeper’s',
    look: 'Cream-coloured quilted canvas, honey-gold patches with a honeycomb pattern, straw, brass and brown leather.',
    follows: gardenersOutfit,
    pieces: {
        beekeepersVeil: {
            name: 'Veil',
            wornOn: 'head',
            alt: 'A very wide, round golden straw hat with a dark brown ribbon, seen from the front and a little above. A thin black net hangs down from the edge of its brim all around like a short curtain and ends in loose folds. The hat is hollow and nothing is under it. One bee sits on the brim.',
            look: 'Golden straw, dark brown ribbon and thin black net.',
            picture: { style: 'facetedFantasy', seed: { pc: 9 }, size: 512 },
        },
        beekeepersCoat: {
            name: 'Coat',
            wornOn: 'torso',
            alt: 'A loose cream canvas coat that ends at the hips, with a high collar, wide sleeves, a slanted closing and large honey-gold patches with a honeycomb pattern sewn onto one shoulder and the hem. No legs.',
            picture: { style: 'facetedFantasy', seed: { pc: 2 }, size: 512 },
        },
        beekeepersSmokerBelt: {
            name: 'Smoker Belt',
            wornOn: 'waist',
            alt: 'A wide, flat brown leather belt closed into a ring and seen straight from the front, with a round brass buckle in the shape of a honeycomb cell in the middle, a small flat leather pouch on one side and a short round brass tin on the other.',
            look: 'Dark brown leather and polished brass.',
            picture: { style: 'facetedFantasy', seed: { pc: 11 }, size: 512 },
        },
        beekeepersGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            alt: 'A pair of long cream canvas gloves with five fingers each, wide flared cuffs tied with brown cord, and honey-gold fingertips.',
            picture: { style: 'facetedFantasy', seed: { pc: 1 }, size: 512 },
        },
        beekeepersBreeches: {
            name: 'Breeches',
            wornOn: 'legs',
            alt: 'A pair of loose cream canvas trousers, both legs full length, gathered into brown leather gaiters below the knees, with one honey-gold honeycomb patch on a thigh.',
            picture: { style: 'facetedFantasy', seed: { pc: 3 }, size: 512 },
        },
        beekeepersHiveSaddle: {
            name: 'Hive Saddle',
            wornOn: 'back',
            alt: 'A quilted cream saddle pad that carries a small wooden beehive on its side, a box with two drawers and a little sloping roof, honey dripping from it, with a few bees around it.',
            picture: { style: 'facetedFantasy', seed: { pc: 3 }, size: 512 },
        },
        beekeepersBoots: {
            name: 'Boots',
            wornOn: 'feet',
            alt: 'A pair of plain, tall brown leather boots with cream canvas cuffs folded over at the top and tied with cord, and round toes.',
            picture: { style: 'facetedFantasy', seed: { pc: 4 }, size: 512 },
        },
        beekeepersHoofSpats: {
            name: 'Hoof Spats',
            wornOn: 'hooves',
            alt: 'Two cream canvas spats standing upright side by side, small enough for a deer’s slender ankles, each buttoned at the side with brass, with a honey-gold rim and a brown leather sole for a cloven hoof with two rounded toes.',
            picture: { style: 'facetedFantasy', seed: { pc: 2 }, size: 512 },
        },
    },
});
