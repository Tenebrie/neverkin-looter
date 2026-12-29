import { defineRoom } from '../defineRoom.ts';

/**
 * A ring around a staircase that nobody can climb, as it ends in a wall. One can lead enemies in a circle, or split up and meet
 * on the far side.
 */
export const grandStaircase = defineRoom({
    turns: 'fixed',
    plan: [
        '##########++####',
        '#F............G#',
        '#......1.......#',
        '#..............+',
        '#....SSSSSS....+',
        '#....SSSSSS....#',
        '+....SSSSSS....#',
        '+....SSSSSS....#',
        '#....SSSSSS....#',
        '#F...SSSSSS.2..#',
        '#..............#',
        '#.C...3......C.#',
        '#.............G#',
        '##########++####',
    ],
    pieces: {
        C: { prop: 'saloonColumn', fills: 'cell' },
        F: { prop: 'fallenChairs', fills: 'spot' },
        G: { prop: 'kelpGrowth', fills: 'spot' },
        S: { prop: 'grandStaircase', fills: 'block' },
    },
});
