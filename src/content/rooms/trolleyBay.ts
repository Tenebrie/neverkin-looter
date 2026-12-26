import { defineRoom } from '../defineRoom.ts';

/**
 * Three lanes between rows of parked trolleys, with a gap in the middle of each row. The lanes always run across the picture,
 * so that one sees who comes along them.
 */
export const trolleyBay = defineRoom({
    turns: 'half',
    plan: [
        '########++########',
        '#c..............c#',
        '+.......1........+',
        '+................+',
        '#.TTTTTU..TTTTTU.#',
        '#................#',
        '#................#',
        '#2.....o..o.....3#',
        '#................#',
        '#.TTTTTU..TTTTTU.#',
        '+................+',
        '+.......4........+',
        '#c..............c#',
        '########++########',
    ],
    pieces: {
        T: { prop: 'parkedTrolleys', fills: 'cell' },
        U: { prop: 'parkedTrolleysEnd', fills: 'cell' },
    },
});
