import { tunable, tuning } from './tuning.ts';

/** Every look that the picture can have besides the usual one, in the order that `picture.look` counts them. */
export const LOOK_NAMES = [
    // Kept in this order, as what was chosen is kept by number.
    ...(['pixel', 'fried', 'ink', 'paint', 'print', 'film'] as const),
    ...(['velvet', 'moonlit', 'gouache'] as const),
    ...([
        'handheld',
        'rampage',
        'woodcut',
        'blueprint',
        'glass',
        'stitched',
        'noir',
        'deep',
        'heat',
    ] as const),
] as const;
export type LookName = (typeof LOOK_NAMES)[number];

const TUNED = 'picture.look';
const chosen = tunable(TUNED, 0, {
    least: 0,
    most: LOOK_NAMES.length,
    help: 'The look of the whole picture, as chosen with look. The usual one with 0',
});

/** What was chosen, or undefined for the usual look. Stays after a reload, as with everything tuned. */
export const getLook = (): LookName | undefined => LOOK_NAMES[Math.round(chosen.value) - 1];

export const chooseLook = (name: LookName | undefined): void =>
    tuning.set(TUNED, name ? LOOK_NAMES.indexOf(name) + 1 : 0);
