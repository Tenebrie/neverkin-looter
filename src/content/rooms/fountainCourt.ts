import { defineRoom } from '../defineRoom.ts';

/**
 * The stage of the Fountain Diva, in front of black water, where the way ends. Her fountain stands behind her, and its grates
 * lie where `diva/stage.ts` has the water come up. The water has to stay at the top.
 */
export const fountainCourt = defineRoom({
    turns: 'mirrored',
    plan: [
        '####################',
        '###~~~~~~~~~~~~~~###',
        '##~~~~~FFFFF~~~~~~##',
        '#~~~~~~FFFFF~~~~~~~#',
        '#......FFFFF.......#',
        '#R.S.R.S.*.S.R.S.R.#',
        '#..................#',
        '+S.R.S.R.S.R.S.R.S.+',
        '+..................+',
        '##.S.R.S.R.S.R.S..##',
        '##................##',
        '###c.S.R.S.R.S..c###',
        '#########++#########',
    ],
    pieces: {
        F: { prop: 'dryFountain', fills: 'block', turn: 0, ground: 'water' },
        R: { prop: 'grateRound', fills: 'spot' },
        S: { prop: 'grateStar', fills: 'spot' },
    },
});
