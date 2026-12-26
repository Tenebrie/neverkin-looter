import { defineRoom } from '../defineRoom.ts';

/**
 * A ring around a black pool, with the moon in the middle of it. Everyone sees everyone across the water, and has to choose a
 * way around. The stairs go down from the far side, so that has to stay at the top.
 */
export const atrium = defineRoom({
    turns: 'mirrored',
    plan: [
        '#########++#########',
        '#c..............UU.#',
        '#...o....1..o...UU.#',
        '#....W...L...N.....#',
        '#....~~E~~~~E~~....#',
        '#....~~E~~~~E~~....#',
        '+....~~~~MM~~D~....+',
        '+.2..~~~~~~~~~~..3.+',
        '#....~~~~~~~~~~....#',
        '#.....N....W.......#',
        '#...o....4.....o...#',
        '#c................c#',
        '#########++#########',
    ],
    pieces: {
        D: { prop: 'upsideDownPalm', fills: 'cell', ground: 'water' },
        E: { prop: 'escalatorNarrow', fills: 'block', ground: 'water' },
        L: { prop: 'mannequinLonging', fills: 'spot', turn: 'end' },
        M: { prop: 'moonlight', fills: 'block', ground: 'water' },
        N: { prop: 'mannequinListening', fills: 'spot', turn: 'end' },
        U: { prop: 'escalatorToNowhere', fills: 'block' },
        W: { prop: 'mannequinWaiting', fills: 'spot', turn: 'end' },
    },
});
