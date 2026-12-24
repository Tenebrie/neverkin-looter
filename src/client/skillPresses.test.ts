import { beforeEach, expect, it } from 'vitest';
import type { SkillSlot } from '../sim/world.ts';
import { createSkillPresses } from './skillPresses.ts';

const [ATTACK, KICK] = [0, 2] as const;
let presses: ReturnType<typeof createSkillPresses>;
let held: SkillSlot[];
beforeEach(() => {
    presses = createSkillPresses();
    held = [];
});

/** What is wanted on each of so many ticks. */
const run = (ticks: number, { isBusy = false, ready = [ATTACK, KICK] as SkillSlot[] } = {}) =>
    Array.from({ length: ticks }, () =>
        presses.take(
            (slot) => ready.includes(slot),
            (slot) => held.includes(slot),
            () => isBusy,
        ),
    );

it('remembers a tap for the whole of a slow swing, and then goes back to what is held', () => {
    held = [ATTACK];
    presses.add(ATTACK);
    presses.add(KICK);
    expect(new Set(run(55, { isBusy: true }))).toEqual(new Set([KICK]));
    expect(run(1)).toEqual([KICK]);
    presses.used(KICK);
    expect(run(2, { isBusy: true })).toEqual([ATTACK, ATTACK]);
});

it('forgets a tap soon when nothing is in its way, and at last also when something is', () => {
    presses.add(KICK);
    expect(run(30, { ready: [] })).not.toContain(KICK);
    expect(run(1)).toEqual([undefined]);
    presses.add(KICK);
    run(100, { isBusy: true, ready: [] });
    expect(run(1)).toEqual([undefined]);
});

it('starts nothing twice for one press', () => {
    presses.add(ATTACK);
    expect(run(1)).toEqual([ATTACK]);
    presses.used(ATTACK);
    expect(run(1, { isBusy: true })).toEqual([undefined]);
    presses.add(ATTACK);
    presses.forget();
    expect(run(1)).toEqual([undefined]);
});
