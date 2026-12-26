import { defineRoom } from '../defineRoom.ts';

/** Two yards with one gap between them. Whoever holds the gap decides who gets through. */
export const brokenWall = defineRoom({
    turns: 'any',
    plan: [
        '####++############',
        '#c......##......c#',
        '#.......##.......#',
        '#..2....##.....3.#',
        '+............1...#',
        '+................+',
        '#................+',
        '#.......##..$....#',
        '#...4...##.......#',
        '#c......##......c#',
        '###########++#####',
    ],
});
