import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createErrorLog } from './errorLog.ts';

let printed: string[];
beforeEach(() => {
    vi.useFakeTimers();
    printed = [];
});
afterEach(() => vi.useRealTimers());

const create = () =>
    createErrorLog((...parts) => printed.push(parts.map((part) => String(part)).join(' ')), 1000);
/** Always from the same place in the code. */
const make = (message: string) => new Error(message);

it('prints an error at once, and how often it came again after a while', () => {
    const report = create();
    for (let tick = 0; tick < 60; tick++) report('Failed:', make('broken'));
    expect(printed).toEqual(['Failed: Error: broken']);
    vi.advanceTimersByTime(1000);
    expect(printed).toHaveLength(2);
    expect(printed[1]).toContain('59 more times');
    expect(printed[1]).toContain('broken');
    // It goes on, and then stops.
    report('Failed:', make('broken'));
    vi.advanceTimersByTime(1000);
    expect(printed).toHaveLength(3);
    vi.advanceTimersByTime(5000);
    expect(printed).toHaveLength(3);
    // Long after, it is news again.
    report('Failed:', make('broken'));
    expect(printed[3]).toBe('Failed: Error: broken');
});

it('takes errors that differ only in their numbers for the same, and prints any other', () => {
    const report = create();
    for (const message of ['actor 12 at 1.5', 'actor 13 at -2', 'no actor'])
        report('Failed:', make(message));
    expect(printed).toEqual(['Failed: Error: actor 12 at 1.5', 'Failed: Error: no actor']);
});

it('takes the same message from another place in the code for another error', () => {
    const report = create();
    report('Failed:', new Error('broken'));
    report('Failed:', new Error('broken'));
    expect(printed).toHaveLength(2);
});

it('prints what was thrown even if it is no error', () => {
    const report = create();
    for (const thrown of ['a', undefined, 'a']) report('Failed:', thrown);
    expect(printed).toEqual(['Failed: a', 'Failed: undefined']);
});
