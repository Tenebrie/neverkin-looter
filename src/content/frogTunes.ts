import type { FrogPart } from '../sim/api.ts';

// What the frog choir rehearses, in semitones above its lowest note. Someone who runs past all of them and back
// hears fifteen notes: eight on the way there, and seven on the way back, as whoever sang last is where one
// turns around. The rhythm is up to their feet.

type Eight = readonly [number, number, number, number, number, number, number, number];
type Seven = readonly [number, number, number, number, number, number, number];

interface FrogTune {
    name: string;
    /** From the first frog to the last, going east. */
    there: Eight;
    /** From the last but one to the first, going west, in the order that they are heard. */
    back: Seven;
}

/** In the order that they are rehearsed, one after every rift, and then from the beginning. */
export const FROG_TUNES: readonly FrogTune[] = [
    {
        name: 'Warming up',
        there: [0, 2, 4, 7, 9, 12, 14, 16],
        back: [14, 12, 9, 7, 4, 2, 0],
    },
    {
        // Beethoven, 1824.
        name: 'Ode to Joy',
        there: [4, 4, 5, 7, 7, 5, 4, 2],
        back: [0, 0, 2, 4, 4, 2, 2],
    },
    {
        name: 'Low Tide',
        there: [9, 12, 14, 16, 14, 12, 9, 7],
        back: [9, 12, 9, 7, 4, 7, 9],
    },
    {
        // Traditional.
        name: 'Frère Jacques',
        there: [0, 2, 4, 0, 0, 2, 4, 0],
        back: [4, 5, 7, 4, 5, 7, 7],
    },
    {
        // Grieg, 1875. It wants to be run faster and faster.
        name: 'In the Hall of the Mountain King',
        there: [0, 2, 3, 5, 7, 3, 7, 6],
        back: [2, 6, 5, 1, 5, 3, 0],
    },
    {
        name: 'Lanterns',
        there: [0, 4, 7, 12, 9, 12, 7, 4],
        back: [5, 9, 7, 4, 2, 4, 0],
    },
];

/** What the frog in one seat sings, counted from the west, in every tune. */
export const listFrogParts = (seat: number): FrogPart[] =>
    FROG_TUNES.map(({ there, back }) => {
        const note = there[seat];
        if (note === undefined) throw new Error(`There is no seat ${seat} in the choir`);
        // The last frog has no note on the way back, and sings its own again.
        return { there: note, back: back[there.length - 2 - seat] ?? note };
    });
