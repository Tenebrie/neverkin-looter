import { expect, it } from 'vitest';
import {
    findLevel,
    getHighestIn,
    getNextDifficulty,
    getNote,
    slideLevel,
    startDifficulty,
} from './levelChoice.ts';

const tiers = [
    [1, 2],
    [3, 4, 5],
    [6, 7],
].map((values) => ({
    label: '',
    progress: { have: 0, all: 1 },
    levels: values.map((value) => ({ value, note: '', does: '', isOpen: value < 5 })),
}));

it('slides through all levels that are open, on into the next tier', () => {
    expect(slideLevel(tiers, 1, 1)).toBe(2);
    expect(slideLevel(tiers, 2, 1)).toBe(3);
    expect(slideLevel(tiers, 3, -1)).toBe(2);
    expect(slideLevel(tiers, 4, 1)).toBe(4);
    expect(slideLevel(tiers, 1, -1)).toBe(1);
    expect(slideLevel([], 1, 1)).toBe(1);
});

it('goes to the highest open level of a tier, if it has one', () => {
    expect([0, 1, 2, 3].map((index) => getHighestIn(tiers, index))).toEqual([
        2,
        4,
        undefined,
        undefined,
    ]);
    expect(findLevel(tiers, 4)?.value).toBe(4);
    expect(findLevel(tiers, 5)).toBeUndefined();
});

it('begins with the difficulty that was chosen last, or the first, and goes round them', () => {
    const all = [{ value: 'easy' }, { value: 'grim' }];
    expect([undefined, 'grim', 'gone'].map((last) => startDifficulty(all, last))).toEqual([
        'easy',
        'grim',
        'easy',
    ]);
    expect(startDifficulty([], 'grim')).toBeUndefined();
    expect(['easy', 'grim'].map((from) => getNextDifficulty(all, from))).toEqual(['grim', 'easy']);
    expect(getNextDifficulty([])).toBeUndefined();
});

it('says about a level what holds for the difficulty, or for all', () => {
    expect(getNote({ note: { easy: 'Mice', grim: 'Rats' } }, 'grim')).toBe('Rats');
    expect(getNote({ note: 'Rats' }, 'easy')).toBe('Rats');
});
