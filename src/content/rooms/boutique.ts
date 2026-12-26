import { defineRoom } from '../defineRoom.ts';

/**
 * Close and crowded: two rows of clothes, a window that is too low to hide anyone, and a chest in the changing room. The
 * window has to stay at the bottom, where one looks in over it.
 */
export const boutique = defineRoom({
    turns: 'mirrored',
    plan: [
        '############',
        '######c.$.c#',
        '######.....#',
        '######..3..#',
        '#cW.....####',
        '#.....L....#',
        '#.1.RR.RR..#',
        '#.........N+',
        '#...RR.RR2.+',
        '#.L.....W..#',
        '#GGGG++GGGG#',
    ],
    pieces: {
        G: { prop: 'glassFront', fills: 'cell' },
        L: { prop: 'mannequinLonging', fills: 'spot', turn: 'end' },
        N: { prop: 'mannequinListening', fills: 'spot', turn: 'end' },
        R: { prop: 'clothesRack', fills: 'block' },
        W: { prop: 'mannequinWaiting', fills: 'spot', turn: 'end' },
    },
});
