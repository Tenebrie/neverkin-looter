import { expect, it } from 'vitest';
import { readCardMessage } from './cardTable.ts';

it('hears how a match went, and that the player leaves', () => {
    expect(readCardMessage({ from: 'cards', result: 'won' })).toEqual({ result: 'won' });
    expect(readCardMessage({ from: 'cards', leave: true })).toEqual({ leave: true });
});

it('takes nothing else for a message', () => {
    for (const other of [
        undefined,
        null,
        'won',
        { result: 'won' },
        { from: 'cards' },
        { from: 'cards', result: 'cheated' },
        { from: 'elsewhere', leave: true },
    ])
        expect(readCardMessage(other)).toBeUndefined();
});
