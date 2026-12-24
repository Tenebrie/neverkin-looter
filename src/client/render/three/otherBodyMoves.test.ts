import { expect, it } from 'vitest';
import { BODIES, testMovesOf } from './testBodyMoves.ts';

it('knows who has hands', () => {
    expect(BODIES).toEqual(expect.arrayContaining(['witch', 'dancer', 'dryad', 'dryadMan']));
    expect(BODIES).not.toContain('rat');
});

// All that no file next to this one tests, also bodies that come later.
testMovesOf(BODIES.filter((name) => !name.startsWith('dancer') && !name.startsWith('witch')));
