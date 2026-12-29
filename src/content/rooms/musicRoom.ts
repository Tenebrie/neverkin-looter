import { defineRoom } from '../defineRoom.ts';

/** The quiet one: a grand piano, and one chair that faces the largest window of the ship. */
export const musicRoom = defineRoom({
    turns: 'fixed',
    plan: [
        '####AAAA####',
        '#F........G#',
        '#.........G#',
        '#....H..PP.#',
        '+.......PP.+',
        '+....L.....+',
        '#..........#',
        '#F........G#',
        '####++######',
    ],
    pieces: {
        A: { prop: 'greatWindow', fills: 'block' },
        F: { prop: 'fallenChairs', fills: 'spot' },
        G: { prop: 'kelpGrowth', fills: 'spot' },
        H: { prop: 'lostChair', fills: 'spot', turn: Math.PI },
        L: { prop: 'crystalDrops', fills: 'spot' },
        P: { prop: 'grandPiano', fills: 'block' },
    },
});
