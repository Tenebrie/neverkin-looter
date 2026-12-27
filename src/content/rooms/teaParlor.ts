import { defineRoom } from '../defineRoom.ts';

/** Tea parlor, from the rift workshop. */
export const teaParlor = defineRoom({
    turns: 'any',
    plan: [
        '##TTTT###',
        '#$~~~~~.+',
        '#.......+',
        '#~....~##',
        '#~c..c~##',
        '#~~cc~~##',
        '##~~~~###',
        '##oSSo###',
        '#########',
    ],
    pieces: {
        S: { prop: 'shopBench', fills: 'block' },
        T: { prop: 'teaWindow', fills: 'block' },
    },
});
