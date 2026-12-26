import { defineRoom } from '../defineRoom.ts';

/** Two quays that meet at a corner. Whoever comes from one can't see who waits on the other. */
export const bentQuay = defineRoom({
    turns: 'any',
    plan: [
        '###++###########',
        '#c.....#########',
        '#......#########',
        '+..2...#########',
        '+......#########',
        '#......#########',
        '#..............#',
        '#..............#',
        '#..1........$..#',
        '#.........3....#',
        '#...o..........#',
        '#c............c#',
        '#####++#########',
    ],
});
