import type { RareNames } from '../sim/api.ts';

/**
 * The words that rares are named with, as Diablo's were, but from the world: the harbour, the
 * weather, the bar and its trades. The second word goes by what the item is worn on, so that each
 * slot sounds like itself.
 */
export const rareNames: RareNames = {
    first: [
        'Brine',
        'Small-Hours',
        'Gutter',
        'Copper',
        'Tidewrack',
        'Lamplit',
        'Rust',
        'Bilge',
        'Last-Call',
        'Salt',
        'Fog',
        'Ember',
        'Mended',
        'Tin',
        'Dockside',
        'Squall',
    ],
    second: {
        feet: ['Stride', 'March', 'Drift', 'Shuffle', 'Wander'],
        hooves: ['Stride', 'Canter', 'Drift', 'Trot', 'Wander'],
        hands: ['Grasp', 'Knuckle', 'Clutch', 'Grip', 'Fist'],
        torso: ['Keep', 'Hearth', 'Shell', 'Mantle', 'Bulwark'],
        legs: ['Waltz', 'Stance', 'Wade', 'Kneel', 'Step'],
        head: ['Crown', 'Brow', 'Lookout', 'Halo', 'Thought'],
        waist: ['Knot', 'Cinch', 'Tether', 'Coil', 'Hitch'],
        back: ['Burden', 'Haul', 'Load', 'Pack', 'Freight'],
        weapon: ['Mender', 'Comet', 'Lullaby', 'Bite', 'Toast'],
    },
};
