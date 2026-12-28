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
            alt: 'A wide-brimmed golden straw hat with a dark brown band, seen from the front and a little above, a fine, half see-through black net veil hanging down all around from its brim, and one bee sitting on the brim.',
        },
        beekeepersCoat: {
            name: 'Coat',
            wornOn: 'torso',
            alt: 'A loose cream canvas coat that ends at the hips, with a high collar, wide sleeves, a slanted closing and large honey-gold patches with a honeycomb pattern sewn onto one shoulder and the hem. No legs.',
        },
        beekeepersSmokerBelt: {
            name: 'Smoker Belt',
            wornOn: 'waist',
            alt: 'A brown leather belt closed into a ring and seen straight from the front, with a brass buckle, a small round brass bee smoker with a spout and a wisp of smoke hanging from it, and a little jar of glowing honey.',
        },
        beekeepersGloves: {
            name: 'Gloves',
            wornOn: 'hands',
            alt: 'A pair of long cream canvas gloves with five fingers each, wide flared cuffs tied with brown cord, and honey-gold fingertips.',
        },
        beekeepersBreeches: {
            name: 'Breeches',
            wornOn: 'legs',
            alt: 'A pair of loose cream canvas trousers, both legs full length, gathered into brown leather gaiters below the knees, with one honey-gold honeycomb patch on a thigh.',
        },
        beekeepersHiveSaddle: {
            name: 'Hive Saddle',
            wornOn: 'back',
            alt: 'A quilted cream saddle pad that carries a small wooden beehive on its side, a box with two drawers and a little sloping roof, honey dripping from it, with a few bees around it.',
        },
        beekeepersBoots: {
            name: 'Boots',
            wornOn: 'feet',
            alt: 'A pair of plain, tall brown leather boots with cream canvas cuffs folded over at the top and tied with cord, and round toes.',
        },
        beekeepersHoofSpats: {
            name: 'Hoof Spats',
            wornOn: 'hooves',
            alt: 'Two cream canvas spats standing upright side by side, small enough for a deer’s slender ankles, each buttoned at the side with brass, with a honey-gold rim and a brown leather sole for a cloven hoof with two rounded toes.',
        },
    },
});
