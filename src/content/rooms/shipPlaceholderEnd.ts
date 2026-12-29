import { defineRoom } from '../defineRoom.ts';

/** A placeholder: an empty hall to end a rift in, until the ship has one of its own. */
export const shipPlaceholderEnd = defineRoom({
    turns: 'fixed',
    plan: [
        '##################',
        '#F..............G#',
        '#.....A....A.....#',
        '+........*.......#',
        '+................#',
        '#................#',
        '#HH..............#',
        '#HH..............#',
        '#F..............G#',
        '########++########',
    ],
    pieces: {
        A: { prop: 'crystalDrops', fills: 'spot' },
        F: { prop: 'fallenChairs', fills: 'spot' },
        G: { prop: 'kelpGrowth', fills: 'spot' },
        H: { prop: 'tableHeap', fills: 'block' },
    },
});
