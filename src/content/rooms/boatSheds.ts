import { defineRoom } from '../defineRoom.ts';

/** A way along sheds that are open to it. Each hides someone until one is right in front of it. */
export const boatSheds = defineRoom({
    turns: 'any',
    plan: [
        '##++################',
        '#....###....###...c#',
        '#....###..$.###....#',
        '#..2.###....###.3..#',
        '#....###....###....#',
        '#..................#',
        '+..................+',
        '+........1.........+',
        '#..................#',
        '####....####....####',
        '####....####.4..####',
        '####c...####...c####',
        '#####++#############',
    ],
});
