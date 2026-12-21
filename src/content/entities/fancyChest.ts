import { defineGearChest } from '../defineGearChest.ts';

/** Plain gear, for trying things on. */
export const fancyChest = defineGearChest(
    {
        head: ['pointedHat'],
        torso: ['quiltedVest', 'firefightersCoat'],
        waist: ['ropeBelt', 'emitterBelt'],
        legs: ['patchworkSkirt'],
        hands: ['workGloves', 'frostMittens', 'weldingGloves'],
        feet: ['softBoots'],
        back: ['saddlebags'],
        weapon: ['paringKnife', 'hatchet', 'flarePistol', 'tarotDeck', 'ashSpear'],
    },
    { hot: 0xfff4c8, main: 0xffc65a, deep: 0x9a6a10 },
);
