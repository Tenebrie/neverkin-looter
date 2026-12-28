import { defineItem } from '../../defineItem.ts';

/** The user's joke for a friend, who makes a game about a honse. */
export const honseMask = defineItem({
    name: 'Honse Mask',
    wornOn: 'head',
    shape: ['##', '##'],
    // As a unique, among uniques.
    drop: 1,
    icon: 'M20 60 L22 40 Q18 24 28 14 L30 4 L36 11 Q44 14 48 24 L60 40 Q62 48 54 50 Q48 50 44 44 L38 42 Q40 52 46 60 Z M36 22 A3 3 0 1 0 42 22 A3 3 0 1 0 36 22 Z',
    image: {
        alt: 'A rubber horse head mask that covers a whole head: a long brown muzzle with big round nostrils and a goofy half-open mouth showing two rows of big square teeth, wide bulging white eyes that stare in different directions, two upright ears, a floppy black mane of cheap fake hair between them, and a loose wavy hem at the bottom of the neck.',
        style: 'facetedFantasy',
        // Drawn on the user's PC, where a seed gives another picture than here.
        seed: 4,
        size: 512,
    },
    stats: { armor: 1 },
    inherent: ['honse1', 'honse2', 'honse3', 'honse4', 'honse5', 'honse6'],
    turnsInto: 'honse',
    effect: 'You is honse',
    flavor: 'Honse is you',
    hint: 'You is not ready',
});
