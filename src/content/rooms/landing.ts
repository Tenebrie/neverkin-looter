import { defineRoom } from '../defineRoom.ts';

/**
 * A floor in front of dark water, and two pairs of stairs that come up out of it. The water has to stay at the top, where one
 * sees furthest.
 */
export const landing = defineRoom({
    turns: 'mirrored',
    plan: [
        '##############',
        '#~~~~~~~~~~~~#',
        '#~~EE~~~~EE~~#',
        '#~~EE~~~~EE~~#',
        '#~~EE~~~~EE~~#',
        '#..1......2..#',
        '#............#',
        '+.....3......+',
        '+............+',
        '#...P....P...#',
        '#c..........c#',
        '######++######',
    ],
    pieces: {
        E: { prop: 'escalator', fills: 'block', turn: Math.PI, ground: 'water' },
        P: { prop: 'planter', fills: 'cell' },
    },
});
