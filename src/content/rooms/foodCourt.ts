import { defineRoom } from '../defineRoom.ts';

/**
 * A wide floor with four islands of tables, and everyone at once from three sides. The middle is free, and the worst place to
 * be. The counters have to stay at the top, where one sees them from the front.
 */
export const foodCourt = defineRoom({
    turns: 'mirrored',
    plan: [
        '#######++#######',
        '###KKK....KKK###',
        '##..o......o..##',
        '#..2........3..#',
        '#...TT....TT...#',
        '#...TT....TT...#',
        '+..............+',
        '+......1.......+',
        '#...TT....TT...#',
        '#...TT....TT...#',
        '#..o........o..#',
        '##c..........c##',
        '#######++#######',
    ],
    pieces: {
        K: { prop: 'counter', fills: 'cell' },
        T: { prop: 'tableIsland', fills: 'block' },
    },
});
