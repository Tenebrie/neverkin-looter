import { defineRoom } from '../defineRoom.ts';

/**
 * The way in, under the sign of the mall. Its doors are closed, and nobody lives here. The sign has to stay at the top, where
 * one sees it.
 */
export const entrance = defineRoom({
    turns: 'mirrored',
    plan: [
        '####SSSS####',
        '#c........c#',
        '#..........#',
        '+..........+',
        '+....@.....+',
        '#..o....o..#',
        '#...L..W...#',
        '#c........c#',
        '#####++#####',
    ],
    pieces: {
        L: { prop: 'mannequinLonging', fills: 'spot', turn: 'end' },
        S: { prop: 'mallSign', fills: 'block' },
        W: { prop: 'mannequinWaiting', fills: 'spot', turn: 'end' },
    },
});
