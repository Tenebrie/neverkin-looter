import { defineRoom } from '../defineRoom.ts';

/** A way around a warehouse. One can run in circles, or be met from both sides. */
export const warehouseRing = defineRoom({
    turns: 'any',
    plan: [
        '#######++#######',
        '#c............c#',
        '#..............#',
        '#......1.......#',
        '#..............#',
        '#....######....#',
        '+....######....+',
        '+.2..######..3.+',
        '#....######....#',
        '#..............#',
        '#.......4......#',
        '#..............#',
        '#c............c#',
        '#######++#######',
    ],
});
