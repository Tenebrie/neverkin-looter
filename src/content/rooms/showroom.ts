import { defineRoom } from '../defineRoom.ts';

/**
 * Nothing but figures, in rows, and all of them look the same way. One can't get to the chest without breaking a few,
 * and some of them carry bags. The window has to stay at the bottom, where one looks in over it.
 */
export const showroom = defineRoom({
    turns: 'mirrored',
    plan: [
        '############',
        '#c...$....c#',
        '#..........#',
        '#.WNWLNWLN.#',
        '#.....3....#',
        '#.NLWNWLNW.#',
        '#...1......#',
        '#.WNLWNWLN.+',
        '#......2...+',
        '#.LWNWLNW..#',
        '#GGGG++GGGG#',
    ],
    pieces: {
        G: { prop: 'glassFront', fills: 'cell' },
        L: { prop: 'mannequinLonging', fills: 'spot', turn: 'end' },
        N: { prop: 'mannequinListening', fills: 'spot', turn: 'end' },
        W: { prop: 'mannequinWaiting', fills: 'spot', turn: 'end' },
    },
});
