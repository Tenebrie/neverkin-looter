import { defineRoom } from '../defineRoom.ts';

/** Corners. The stacks aren't in line, so nobody sees far, and nobody shoots far. */
export const baggageRoom = defineRoom({
    turns: 'fixed',
    plan: [
        '#####++########',
        '#D...........G#',
        '#..LL..LL.....#',
        '#..LL1.LL.4.LL#',
        '+...........LL#',
        '+.......K.....#',
        '#.5...A....A..+',
        '#LL....LL.3...+',
        '#LL.K..LL.....#',
        '#..2.......LL.#',
        '#D....O....LL.#',
        '########++#####',
    ],
    pieces: {
        A: { prop: 'crystalDrops', fills: 'spot' },
        D: { prop: 'droppedLuggage', fills: 'spot' },
        G: { prop: 'kelpGrowth', fills: 'spot' },
        K: { prop: 'steamerTrunk', fills: 'cell' },
        L: { prop: 'luggageStack', fills: 'block', turn: 'mixed' },
        O: { prop: 'fallenChandelier', fills: 'cell' },
    },
});
