import { expect, it } from 'vitest';
import { createLastPointed, SWITCH_MS } from './lastPointed.ts';

const [FIRST, SECOND] = [1, 2];

/** With the pointer at `x`, `now` milliseconds in. */
const at = (x: number, now: number, isBusy = false) => ({
    ...{ isOn: true, isBusy, pointer: { x, y: 0 }, now },
});

it('keeps the last one until the pointer rests on another', () => {
    const { update } = createLastPointed();
    expect(update(FIRST, at(0, 0))).toBe(FIRST);
    expect(update(undefined, at(10, 1000))).toBe(FIRST);
    expect(update(SECOND, at(20, 1010))).toBe(FIRST);
    expect(update(SECOND, at(20, 1000 + SWITCH_MS))).toBe(FIRST);
    expect(update(SECOND, at(20, 1010 + SWITCH_MS))).toBe(SECOND);
});

it('goes by nobody behind the interface', () => {
    const { update } = createLastPointed();
    update(FIRST, at(0, 0));
    expect(update(SECOND, at(10, 10, true))).toBe(FIRST);
    expect(update(SECOND, at(10, 10 + 2 * SWITCH_MS, true))).toBe(FIRST);
});

it('goes by the pointer alone while edit mode is off', () => {
    const { update } = createLastPointed();
    const off = { ...at(0, 0), isOn: false };
    expect(update(FIRST, off)).toBe(FIRST);
    expect(update(SECOND, off)).toBe(SECOND);
    expect(update(undefined, off)).toBeUndefined();
    // What was pointed at when it goes on stays.
    update(FIRST, off);
    expect(update(undefined, at(5, 5))).toBe(FIRST);
});
