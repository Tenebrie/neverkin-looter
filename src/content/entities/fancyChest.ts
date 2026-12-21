import { defineGearChest } from '../defineGearChest.ts';

/** Plain gear, for trying things on. */
export const fancyChest = defineGearChest(
    [
        'pointedHat',
        'quiltedVest',
        'firefightersCoat',
        'ropeBelt',
        'emitterBelt',
        'patchworkSkirt',
        'workGloves',
        'frostMittens',
        'weldingGloves',
        'softBoots',
        'saddlebags',
        'paringKnife',
        'hatchet',
        'flarePistol',
        'tarotDeck',
        'ashSpear',
    ],
    { hot: 0xfff4c8, main: 0xffc65a, deep: 0x9a6a10 },
);
