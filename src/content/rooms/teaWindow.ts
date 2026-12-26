import { defineRoom } from '../defineRoom.ts';

/**
 * One lit window, with a bench in front of it. No fight and no chest. The table has a cup more for everyone who is here, and
 * nobody says so.
 */
export const teaWindow = defineRoom({
    turns: 'mirrored',
    plan: ['###GGGG###', '#c..BB..c#', '#........#', '+........+', '+........+', '####++####'],
    pieces: {
        B: { prop: 'shopBench', fills: 'block' },
        G: {
            prop: 'teaWindow',
            fills: 'block',
            perPlayer: ['teaCupFirst', 'teaCupSecond', 'teaCupThird', 'teaCupFourth'],
        },
    },
});
