import { defineGearChest } from '../defineGearChest.ts';

/** Curios, which do more than their stats, for trying out what they do together. */
export const curioCabinet = defineGearChest(
    {
        head: ['sporeCrown', 'copperAntenna'],
        torso: ['capacitorVest'],
        waist: ['kindlingPouch', 'thermos'],
        hands: ['shatterglassGauntlets'],
        feet: ['staticSneakers'],
        weapon: ['bloodletterCleaver'],
    },
    { hot: 0xf4e0ff, main: 0xb46aff, deep: 0x4a1a8a },
);
