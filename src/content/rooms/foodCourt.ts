import { defineRoom } from '../defineRoom.ts';

/**
 * A hall where hundreds of people ate: three long rows of tables on each side, and everyone at once from three sides. The
 * middle is free, and the worst place to be. The lanes between the rows are wide enough for a Stray. The counters have to
 * stay at the top, where one sees them from the front. `T` and `U` are the same, as one letter would be one table.
 */
export const foodCourt = defineRoom({
    turns: 'mirrored',
    plan: [
        '#########++#########',
        '##KKKKK......KKKKK##',
        '#........M.........#',
        '#..TTUUo....oTTUU..#',
        '#..TTUU......TTUU..#',
        '+....2........N....+',
        '+..M...........3...+',
        '#..TTUU......TTUU..#',
        '#..TTUU..1...TTUU..#',
        '+..................+',
        '+.....L............+',
        '#..TTUUo....oTTUU..#',
        '#..TTUU......TTUU..#',
        '#c................c#',
        '#########++#########',
    ],
    pieces: {
        K: { prop: 'counter', fills: 'cell' },
        L: { prop: 'mannequinLonging', fills: 'spot', turn: 'end' },
        M: { prop: 'mannequinWaiting', fills: 'spot', turn: 'end' },
        N: { prop: 'mannequinListening', fills: 'spot', turn: 'end' },
        T: { prop: 'tableIsland', fills: 'block' },
        U: { prop: 'tableIsland', fills: 'block' },
    },
});
