import { outfits } from '../allOutfits.ts';
import { defineGearChest } from '../defineGearChest.ts';

/**
 * Every piece of every outfit, for trying on what matches, each rolled anew at the highest level
 * there is for now, as magic, rare and legendary in turn.
 */
export const outfitWardrobe = defineGearChest(
    Object.values(outfits).flatMap(({ kinds }) => kinds),
    { hot: 0xe8fff0, main: 0x5ad6a0, deep: 0x1a6a4a },
    { level: 10, rarities: ['magic', 'rare', 'legendary'] },
);
