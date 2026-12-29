import { defineRoom } from '../defineRoom.ts';

/** Where one comes aboard, without anyone to welcome them. The ship leans to the left in all of its rooms, so none is ever turned. */
export const boardingHall = defineRoom({
    turns: 'fixed',
    plan: [
        '######++######',
        '#D...........#',
        '#.....C....KG#',
        '+...A........+',
        '+.....@......+',
        '#...........S#',
        '#LL......C..S#',
        '#LL.........G#',
        '######++######',
    ],
    pieces: {
        A: { prop: 'crystalDrops', fills: 'spot' },
        C: { prop: 'saloonColumn', fills: 'cell' },
        D: { prop: 'droppedLuggage', fills: 'spot' },
        G: { prop: 'kelpGrowth', fills: 'spot' },
        K: { prop: 'steamerTrunk', fills: 'cell' },
        L: { prop: 'luggageStack', fills: 'block' },
        S: { prop: 'velvetSofa', fills: 'cell', turn: -Math.PI / 2 },
    },
});
