import { defineRoom } from '../defineRoom.ts';

/** Around a corner and back again, past a boat that nobody will mend. The chest is at the far end. */
export const dryDock = defineRoom({
    turns: 'any',
    plan: [
        '###++###########',
        '#c....####....c#',
        '#.....####.....#',
        '+..2..####..$..#',
        '+.....####.....#',
        '#.....####.....#',
        '#.....####..3..#',
        '#..............#',
        '#...BB.........#',
        '#...BB..1......#',
        '#..............#',
        '#c............c#',
        '######++########',
    ],
    pieces: {
        B: { prop: 'wreckedBoat', fills: 'block' },
    },
});
