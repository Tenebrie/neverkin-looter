import { defineRoom } from '../defineRoom.ts';

/**
 * An S. Two long tables cut the room, so one sees those behind a table before one can reach them. Everything that wasn't
 * bolted down is a heap on the left, where downhill is.
 */
export const diningSaloon = defineRoom({
    turns: 'fixed',
    plan: [
        '###########++###',
        '#F.....TT.....G#',
        '#...L..TT......+',
        '#HH....UU.3....+',
        '#HH.1..UU......#',
        '#IIJJ..TT..TT..#',
        '#IIJJ..TT..TT..#',
        '#HH...2....UU..#',
        '#HH..O..L..UU4.#',
        '+..........TT..#',
        '+F.........TT.G#',
        '###++###########',
    ],
    pieces: {
        F: { prop: 'fallenChairs', fills: 'spot' },
        G: { prop: 'kelpGrowth', fills: 'spot' },
        H: { prop: 'tableHeap', fills: 'block', turn: 0.08 },
        I: { prop: 'tableHeap', fills: 'block', turn: 0.3 },
        J: { prop: 'tableHeapLaid', fills: 'block' },
        L: { prop: 'crystalDrops', fills: 'spot' },
        O: { prop: 'fallenChandelier', fills: 'cell' },
        T: { prop: 'longTable', fills: 'block' },
        U: { prop: 'longTable', fills: 'block' },
    },
});
