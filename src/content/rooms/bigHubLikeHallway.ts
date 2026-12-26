import { defineRoom } from '../defineRoom.ts';

/** Big hub like hallway, from the rift workshop. */
export const bigHubLikeHallway = defineRoom({
    turns: 'any',
    plan: [
        '###++###########',
        '#BB...c#########',
        '#......#########',
        '#......#########',
        '+...1..#########',
        '+......###.#WW##',
        '#......o.o..WW.#',
        '#C.............#',
        '#AA............+',
        '+...3..o.o..2..+',
        '+......###.....#',
        '#c....c###c...c#',
        '############++##',
    ],
    pieces: {
        A: { prop: 'cornerNets', fills: 'cell', turn: 'mixed' },
        B: { prop: 'cornerAnchor', fills: 'cell', turn: 'mixed' },
        C: { prop: 'cornerCrates', fills: 'cell', turn: 'mixed' },
        W: { prop: 'wreckedBoat', fills: 'block' },
    },
});
