import { defineRoom } from '../defineRoom.ts';

/** A U around one long table, with the chest at its far end. Its stoves are missing so far, and a table stands in for them. */
export const shipGalley = defineRoom({
    turns: 'fixed',
    plan: [
        '############',
        '#D..TT...$.#',
        '#...TT.....#',
        '#.1.UU.....#',
        '#...UU..3..#',
        '#...TT.....#',
        '#...TT....K#',
        '#.A...2....#',
        '#.........G#',
        '#++#########',
    ],
    pieces: {
        A: { prop: 'crystalDrops', fills: 'spot' },
        D: { prop: 'droppedLuggage', fills: 'spot' },
        G: { prop: 'kelpGrowth', fills: 'spot' },
        K: { prop: 'steamerTrunk', fills: 'cell' },
        T: { prop: 'longTable', fills: 'block' },
        U: { prop: 'longTable', fills: 'block' },
    },
});
