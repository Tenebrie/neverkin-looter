import { defineOutfit } from '../defineOutfit.ts';
import { weldersOutfit } from './weldersOutfit.ts';

/** They fly their birds from the tops of the pylons, and dress to be seen from up there. */
export const falconersOutfit = defineOutfit({
    name: 'Falconer’s',
    look: 'Deep red wool, layered blue-black feathers, navy silk, dark brown leather and small brass bells.',
    follows: weldersOutfit,
    firstStats: { evasion: 12, ferocity: 36 },
    pieces: {
        falconersHat: {
            name: 'Plumed Hat',
            wornOn: 'head',
            wornModel: { name: 'plumedHat', color: 0x3a1a15, trim: 0x641b18 },
            alt: 'A dark brown leather hat with a tall, creased crown and a very wide brim that droops at the back and is turned up on one side, where a brass button holds three long feathers: one lime green, one cream and one red. The hat is hollow and nothing is under it.',
            look: 'Dark brown leather, deep red ribbon and brass.',
            picture: { style: 'facetedFantasy', seed: 3, size: 512 },
        },
        falconersCoat: {
            name: 'Feathered Coat',
            wornOn: 'torso',
            wornModel: { name: 'featheredCoat', color: 0x7a221d, trim: 0x20304a },
            alt: 'A deep red wool coat, open at the front and split into long tails, with a white cravat, two rows of brass buttons and wide sleeves. A big mantle of layered blue-black feathers lies over its shoulders, larger on one side than on the other. No legs.',
            look: 'Deep red wool, blue-black feathers on the shoulders, white linen and small brass buttons.',
            picture: { style: 'facetedFantasy', seed: 12, size: 512 },
        },
        falconersSash: {
            name: 'Sash Belt',
            wornOn: 'waist',
            wornModel: { name: 'sashBelt', color: 0x26385a, trim: 0x55341f },
            alt: 'A wide, flat navy silk sash closed into a ring and seen straight from the front, with a brown leather belt and a big round brass buckle over it in the middle, a small flat leather pouch on either side, and the two short ends of the sash, with golden tips, stretched out flat to one side.',
            look: 'Navy silk, dark brown leather and polished brass.',
            picture: { style: 'facetedFantasy', seed: 11, size: 512 },
        },
        falconersGlove: {
            name: 'Glove',
            wornOn: 'hands',
            wornModel: { name: 'falconryGlove', color: 0x5c3520, trim: 0xa06b3c },
            alt: 'One huge, stiff falconry glove of thick dark brown leather, with five fingers and a wide flared cuff as long as a forearm, studded with brass, from which two small brass bells hang on red cords. Beside it lies a short, light brown leather bracer with laces.',
            look: 'Dark brown leather, light brown leather and small brass bells.',
            picture: { style: 'facetedFantasy', seed: 12, size: 512 },
        },
        falconersBreeches: {
            name: 'Breeches',
            wornOn: 'legs',
            wornModel: { name: 'jodhpurs', color: 0x5d5e60, trim: 0x4a2f20 },
            alt: 'A pair of grey wool riding breeches, both legs full length, with full, rounded, puffed thighs that narrow at the knees, close-fitting lower legs with a row of small buttons, and dark brown leather patches sewn onto the insides of the thighs.',
            look: 'Grey wool and dark brown leather.',
            picture: { style: 'facetedFantasy', seed: 12, size: 512 },
        },
        falconersCadge: {
            name: 'Cadge',
            wornOn: 'back',
            wornModel: { name: 'falconPerch', color: 0x7c2620, trim: 0x26385a },
            alt: 'A long saddle cloth of soft, deep red wool, seen straight from the side, curved along the top like the back of a deer and hanging down in gentle folds, with a wide navy border, thin gold trim, a leather girth strap and a row of small brass bells along the whole hem. On the middle of its top is a low wooden perch, a straight round bar on two short posts, and on the bar sits one calm, upright, blindfolded slate-blue falcon with a pale, barred breast, wearing a bright red leather hood. The red hood wraps its whole head like a helmet, with a wide red blindfold across the eyes, a small tuft of feathers on top and only the hooked beak free.',
            look: 'Deep red wool, navy silk, dark brown leather and small brass bells.',
            picture: { style: 'facetedFantasy', seed: 52, size: 512 },
        },
        falconersBoots: {
            name: 'Laced Boots',
            wornOn: 'feet',
            wornModel: { name: 'lacedKneeBoots', color: 0x452a1c, trim: 0xa06b3c },
            alt: 'A pair of dark brown leather boots up to the knee, with wide cuffs folded over at the top, light brown laces crossed all the way up the front, pointed toes and low heels.',
            look: 'Dark brown leather, light brown laces and brass.',
            picture: { style: 'facetedFantasy', seed: 3, size: 512 },
        },
        falconersHoofJesses: {
            name: 'Hoof Jesses',
            wornOn: 'hooves',
            wornModel: { name: 'hoofJesses', color: 0x452a1c, trim: 0xa06b3c },
            alt: 'Two short dark brown leather boots made for a deer’s cloven hooves, standing upright side by side, each with light brown straps wound around the ankle and one small brass bell hanging from them.',
            look: 'Dark brown leather, light brown straps and small brass bells.',
            picture: { style: 'facetedFantasy', seed: 2, size: 512 },
        },
    },
});
