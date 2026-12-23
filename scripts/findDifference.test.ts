import { expect, it } from 'vitest';
import { findDifference } from './findDifference.ts';

it('finds the first part that differs, and where it is', () => {
    const was = { tick: 1, actors: [{ health: 5 }, { health: 7, buffs: {} }] };
    expect(findDifference(was, structuredClone(was))).toBeUndefined();
    const is = { tick: 1, actors: [{ health: 5 }, { health: 6, buffs: {} }] };
    expect(findDifference(was, is)).toEqual({ path: 'actors.1.health', was: 7, is: 6 });
});

it('finds what is missing or new', () => {
    expect(findDifference({ a: 1 }, {})).toEqual({ path: 'a', was: 1, is: undefined });
    expect(findDifference([], [2])).toEqual({ path: '0', was: undefined, is: 2 });
    expect(findDifference(null, {})).toEqual({ path: '', was: null, is: {} });
});
