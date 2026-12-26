import { defineRoom } from '../defineRoom.ts';

/** Long and narrow, so that everyone is either ahead or behind, and those who shoot see far. */
export const longQuay = defineRoom({
    turns: 'any',
    plan: [
        '##########++##########',
        '#c.....o......o.....c#',
        '+....................+',
        '+..3......2......1...+',
        '#....................#',
        '#c.......o..........c#',
        '####++################',
    ],
});
