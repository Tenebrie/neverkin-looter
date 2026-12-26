import { defineRoom } from '../defineRoom.ts';

/**
 * A half-round floor in front of black water, where the way ends. The middle of the water is kept free for a fountain of
 * 8 m, which isn't there yet. The water has to stay at the top.
 */
export const fountainCourt = defineRoom({
    turns: 'mirrored',
    plan: [
        '####################',
        '###~~~~~~~~~~~~~~###',
        '##~~~~~~~~~~~~~~~~##',
        '#~~~~~~~~~~~~~~~~~~#',
        '#.......~~~~.......#',
        '#........*.........#',
        '#..................#',
        '+..................+',
        '+..................+',
        '##................##',
        '##................##',
        '###c............c###',
        '#########++#########',
    ],
});
