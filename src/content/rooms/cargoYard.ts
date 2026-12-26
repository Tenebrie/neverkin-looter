import { defineRoom } from '../defineRoom.ts';

/** Rows of crates, too low to hide anyone, and in the way of everyone who comes running. */
export const cargoYard = defineRoom({
    turns: 'any',
    plan: [
        '########++##########',
        '#c................c#',
        '#........1.........#',
        '#..CC..CC..CC..CC..#',
        '#..................#',
        '+..................+',
        '+...CC..CC..CC..CC.+',
        '#.2..............3.#',
        '#..................#',
        '#..CC..CC..CC..CC..#',
        '#........4.........#',
        '#c................c#',
        '##########++########',
    ],
    pieces: {
        C: { prop: 'cornerCrates', fills: 'cell', turn: 'mixed' },
    },
});
