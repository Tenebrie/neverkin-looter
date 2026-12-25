import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { BODIES, testMovesOf } from './testBodyMoves.ts';

it('knows who has hands', () => {
    expect(BODIES).toEqual(expect.arrayContaining(['witch', 'dancer', 'dryad', 'dryadMan']));
    expect(BODIES).not.toContain('rat');
});

// All that have no file of their own next to this one, also bodies that come later.
testMovesOf(
    BODIES.filter((name) => !existsSync(join(import.meta.dirname, `${name}Moves.test.ts`))),
);
