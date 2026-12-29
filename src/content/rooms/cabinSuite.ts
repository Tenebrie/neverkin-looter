import { defineRoom } from '../defineRoom.ts';

/** The largest cabin of the ship, which somebody left in a hurry, and without their shoes. */
export const cabinSuite = defineRoom({
    turns: 'fixed',
    plan: [
        '####++####',
        '#F..E...G#',
        '#...1....#',
        '#S......K#',
        '#S....2..#',
        '#..3...$.#',
        '#D......G#',
        '##########',
    ],
    pieces: {
        D: { prop: 'droppedLuggage', fills: 'spot' },
        E: { prop: 'eveningShoes', fills: 'spot' },
        F: { prop: 'fallenChairs', fills: 'spot' },
        G: { prop: 'kelpGrowth', fills: 'spot' },
        K: { prop: 'steamerTrunk', fills: 'cell' },
        S: { prop: 'velvetSofa', fills: 'cell', turn: Math.PI / 2 },
    },
});
