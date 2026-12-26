import { defineRoom } from '../defineRoom.ts';

/**
 * Two galleries along a strip of water, joined at both ends and by a bridge. Whoever shoots stands in plain sight on the
 * other side, and the shortest way there is the narrowest. The way in and the way on are mostly in different galleries.
 */
export const promenade = defineRoom({
    turns: 'half',
    plan: [
        '##++################',
        '#c................c#',
        '+......o....o......#',
        '+.........1........#',
        '#...M.........N....#',
        '#...~~~~~..~~~~~...#',
        '#...~~~~~..~~~~~...#',
        '#..................#',
        '#....2........3.N..+',
        '#P.M...o....o......+',
        '#c................c#',
        '################++##',
    ],
    pieces: {
        M: { prop: 'mannequinWaiting', fills: 'spot', turn: 'end' },
        N: { prop: 'mannequinListening', fills: 'spot', turn: 'end' },
        P: { prop: 'planter', fills: 'cell' },
    },
});
