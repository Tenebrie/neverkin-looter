import { expect, it } from 'vitest';
import { TICK_RATE } from './config.ts';
import { ASSIST_SECONDS, createKillCredit } from './killCredit.ts';

const LONG = ASSIST_SECONDS * TICK_RATE;

it('goes to all who hurt someone lately, also those who came back after a long time', () => {
    const world = { tick: 0 };
    const credit = createKillCredit(world);
    for (const source of [1, 2, 3]) credit.note(9, source);
    world.tick = LONG;
    credit.note(9, 2);
    // Someone new, by when the first ones are just in time.
    credit.note(9, 4);
    world.tick = LONG + 1;
    credit.note(9, 5);
    credit.note(9, 1);
    expect(credit.settle(9, 5).sort()).toEqual([1, 2, 4, 5]);
    expect(credit.settle(9, 5)).toEqual([5]);
});
