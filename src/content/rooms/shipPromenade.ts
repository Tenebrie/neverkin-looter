import { defineRoom } from '../defineRoom.ts';

/**
 * A long line under the windows. Someone is ahead, and someone comes from behind, as the third group sleeps in the alcove. The
 * windows have to stay at the top, where one sees them.
 */
export const shipPromenade = defineRoom({
    turns: 'fixed',
    plan: [
        '######################',
        '#FC..S......K.S....CG#',
        '+......1.............+',
        '+.....L.......L..2...+',
        '#....................#',
        '#FC....O.......D...CG#',
        '########......########',
        '########E.3..G########',
        '########++############',
    ],
    pieces: {
        C: { prop: 'saloonColumn', fills: 'cell' },
        D: { prop: 'droppedLuggage', fills: 'spot' },
        E: { prop: 'eveningShoes', fills: 'spot' },
        F: { prop: 'fallenChairs', fills: 'spot' },
        G: { prop: 'kelpGrowth', fills: 'spot' },
        K: { prop: 'steamerTrunk', fills: 'cell', turn: 0.2 },
        L: { prop: 'crystalDrops', fills: 'spot' },
        O: { prop: 'lostChair', fills: 'spot', turn: Math.PI },
        S: { prop: 'velvetSofa', fills: 'cell' },
    },
});
