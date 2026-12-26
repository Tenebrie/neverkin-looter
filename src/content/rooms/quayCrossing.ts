import { defineRoom } from '../defineRoom.ts';

/** Four short quays that meet. The middle is the way to everywhere, and open to all sides. */
export const quayCrossing = defineRoom({
    turns: 'any',
    plan: [
        '#######++#######',
        '#####......#####',
        '#####......#####',
        '#####..2...#####',
        '#####......#####',
        '#c............c#',
        '+..............+',
        '+.3....1.....4.+',
        '#..............#',
        '#c............c#',
        '#####......#####',
        '#####...5..#####',
        '#####......#####',
        '#######++#######',
    ],
});
